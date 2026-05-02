import datetime
import importlib
import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))


def _client_with_no_kimi_key() -> TestClient:
    os.environ['KIMI_API_KEY'] = ''
    import app.main as main_module

    importlib.reload(main_module)
    return TestClient(main_module.app)


def test_la_api_devuelve_los_campos_publicos_esperados():
    # Verifica contrato público mínimo del endpoint diario.
    client = _client_with_no_kimi_key()

    response = client.get('/api/v1/analysis/daily')
    assert response.status_code == 200

    payload = response.json()
    assert isinstance(payload, list)
    assert len(payload) >= 3

    tickers = {item['ticker'] for item in payload}
    assert 'FMTY14' in tickers

    for item in payload:
        assert 'ticker' in item
        assert 'headline' in item
        assert 'thesis_summary' in item
        assert 'signal' in item
        assert 'valuation' in item
        assert isinstance(item['signal']['action'], str)
        assert isinstance(item['signal']['confidence'], (float, int))
        assert isinstance(item['signal']['reasons'], list)
        assert 'fair_value_low' in item['valuation']
        assert 'fair_value_high' in item['valuation']


def test_usa_un_fallback_controlado_si_no_hay_configuracion_llm():
    # Si no hay key de LLM, la API debe seguir devolviendo análisis usable.
    client = _client_with_no_kimi_key()

    response = client.get('/api/v1/analysis/daily')
    assert response.status_code == 200

    payload = response.json()
    assert len(payload) > 0

    for item in payload:
        assert item['ticker']
        assert item['headline']
        assert item['thesis_summary']
        assert item['signal']['action'] in {'accumulate', 'hold', 'sell', 'wait', 'avoid'}
        assert 0 <= float(item['signal']['confidence']) <= 1


def test_no_duplica_el_snapshot_cuando_el_job_diario_corre_dos_veces():
    # Ejecutar dos veces el job del día no debe crear duplicados por fecha+ticker.
    client = _client_with_no_kimi_key()

    first = client.post('/api/v1/jobs/daily-analysis/run')
    second = client.post('/api/v1/jobs/daily-analysis/run')

    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json()['snapshots_total'] == second.json()['snapshots_total']

    today = datetime.date.today().isoformat()
    history = client.get(f'/api/v1/history/FMTY14?date={today}')
    assert history.status_code == 200
    rows = history.json()
    assert len(rows) == 1
    assert rows[0]['ticker'] == 'FMTY14'


def test_guarda_y_reutiliza_la_watchlist_entre_sesiones():
    # Guarda watchlist y comprueba que persiste en lecturas posteriores.
    client = _client_with_no_kimi_key()

    save = client.post('/api/v1/user/watchlist', json={'user_id': 'u1', 'ticker': 'FMTY14', 'enabled': True})
    assert save.status_code == 200

    first_read = client.get('/api/v1/user/watchlist?user_id=u1')
    second_read = client.get('/api/v1/user/watchlist?user_id=u1')
    assert 'FMTY14' in first_read.json()['tickers']
    assert 'FMTY14' in second_read.json()['tickers']


def test_eliminar_de_watchlist_hace_que_deje_de_aparecer():
    # Al deshabilitar un ticker, debe desaparecer de la watchlist persistida.
    client = _client_with_no_kimi_key()

    client.post('/api/v1/user/watchlist', json={'user_id': 'u2', 'ticker': 'FUNO11', 'enabled': True})
    remove = client.post('/api/v1/user/watchlist', json={'user_id': 'u2', 'ticker': 'FUNO11', 'enabled': False})
    assert remove.status_code == 200

    read = client.get('/api/v1/user/watchlist?user_id=u2')
    assert 'FUNO11' not in read.json()['tickers']


def test_guarda_y_reaplica_preferencias_al_reiniciar():
    # Persistencia de preferencias del usuario entre consultas.
    client = _client_with_no_kimi_key()

    save = client.post('/api/v1/user/preferences', json={'user_id': 'u3', 'profile': 'conservador', 'sort_by': 'yield'})
    assert save.status_code == 200

    reopened = client.get('/api/v1/user/preferences?user_id=u3')
    assert reopened.status_code == 200
    body = reopened.json()
    assert body['profile'] == 'conservador'
    assert body['sort_by'] == 'yield'


@pytest.mark.parametrize(
    'payload,expected_action',
    [
        ({'price': 90, 'fair_low': 100, 'fair_high': 120, 'score_total': 70, 'opa_active': False}, 'accumulate'),
        ({'price': 105, 'fair_low': 100, 'fair_high': 120, 'score_total': 60, 'opa_active': False}, 'hold'),
        ({'price': 140, 'fair_low': 100, 'fair_high': 120, 'score_total': 80, 'opa_active': False}, 'sell'),
    ],
)
def test_asigna_la_categoria_correcta_al_cruzar_umbrales(payload, expected_action):
    # Reglas públicas de señal según umbrales de precio y score.
    client = _client_with_no_kimi_key()
    resp = client.post('/api/v1/rules/derive-signal', json=payload)
    assert resp.status_code == 200
    assert resp.json()['action'] == expected_action


def test_crea_una_notificacion_cuando_un_activo_cruza_un_umbral_configurado():
    # Debe crear alerta cuando se cruza por primera vez la zona configurada.
    client = _client_with_no_kimi_key()

    res = client.post('/api/v1/alerts/evaluate', json={'user_id': 'u4', 'ticker': 'FMTY14', 'price': 10.0, 'fair_value_low': 12.0})
    assert res.status_code == 200
    body = res.json()
    assert body['created'] is True
    assert body['notification']['ticker'] == 'FMTY14'


def test_no_repite_una_alerta_mientras_el_mismo_evento_sigue_vigente():
    # No debe duplicar alerta si el evento continúa activo sin cambios.
    client = _client_with_no_kimi_key()

    first = client.post('/api/v1/alerts/evaluate', json={'user_id': 'u5', 'ticker': 'DANHOS13', 'price': 20.0, 'fair_value_low': 25.0})
    second = client.post('/api/v1/alerts/evaluate', json={'user_id': 'u5', 'ticker': 'DANHOS13', 'price': 20.0, 'fair_value_low': 25.0})

    assert first.json()['created'] is True
    assert second.json()['created'] is False

    alerts = client.get('/api/v1/alerts?user_id=u5').json()
    assert len(alerts) == 1


def test_ajusta_la_distribucion_cuando_el_usuario_ya_esta_sobreexpuesto():
    # Reduce asignación al ticker ya sobreexpuesto en cartera existente.
    client = _client_with_no_kimi_key()

    resp = client.post(
        '/api/v1/analysis/allocation',
        json={
            'budget_mxn': 10000,
            'profile': 'conservador',
            'existing_positions': [{'ticker': 'DANHOS13', 'quantity': 150, 'avg_cost': 25.17}],
            'allowed_tickers': ['DANHOS13', 'FUNO11', 'FMTY14'],
            'max_positions': 3,
            'allow_cash_buffer_pct': 10,
        },
    )
    assert resp.status_code == 200
    payload = resp.json()['allocations']

    by_ticker = {row['ticker']: row for row in payload}
    assert by_ticker['DANHOS13']['allocation_pct'] < by_ticker['FUNO11']['allocation_pct']
    assert by_ticker['DANHOS13']['allocation_pct'] < by_ticker['FMTY14']['allocation_pct']
