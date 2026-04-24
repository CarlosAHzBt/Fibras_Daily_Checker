/// <reference types="chrome"/>

// Abrir el Side Panel al hacer clic en el ícono de la extensión
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error) => console.error(error));

// URL absoluta del ícono (necesaria para que macOS pueda renderizar la notificación)
const ICON_URL = chrome.runtime.getURL('128.png');

chrome.runtime.onInstalled.addListener(() => {
  // Crear alarma diaria para refrescar
  chrome.alarms.create("daily_analysis_fetch", {
    periodInMinutes: 1440 // 24 horas
  });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "daily_analysis_fetch") {
    fetchDailyAnalysis();
  }
});

async function fetchDailyAnalysis() {
  try {
    const res = await fetch('http://localhost:8000/api/v1/analysis/daily');
    const newAnalysis = await res.json();
    
    // Recuperar el análisis viejo del storage
    const storageResult = await chrome.storage.local.get(['daily_analysis']);
    const oldAnalysis = storageResult.daily_analysis;
    
    const alerts: string[] = [];
    
    // Comparar logic (V2)
    if (oldAnalysis && Array.isArray(oldAnalysis) && Array.isArray(newAnalysis)) {
      // Crear un mapa del viejo análisis para búsquedas rápidas
      const oldMap = new Map();
      oldAnalysis.forEach((fibra: any) => oldMap.set(fibra.ticker, fibra));
      
      // Comparar el nuevo contra el viejo
      newAnalysis.forEach((newFibra: any) => {
        const oldFibra = oldMap.get(newFibra.ticker);
        if (oldFibra && oldFibra.signal && newFibra.signal) {
          if (oldFibra.signal.action !== newFibra.signal.action) {
            alerts.push(`${newFibra.ticker}: de ${oldFibra.signal.action.toUpperCase()} a ${newFibra.signal.action.toUpperCase()}`);
          }
        }
      });
    }

    // Actualizar el storage con los datos frescos (siempre)
    await chrome.storage.local.set({ daily_analysis: newAnalysis });

    // Enviar notificación solo si hay alertas
    if (alerts.length > 0) {
      chrome.notifications.create({
        type: "basic",
        iconUrl: ICON_URL,
        title: "¡Alerta de Cambio en FIBRAs!",
        message: alerts.join('\n')
      });
    } else if (!oldAnalysis) {
      // Primera vez corriendo la extensión
      chrome.notifications.create({
        type: "basic",
        iconUrl: ICON_URL,
        title: "Análisis FIBRAs sincronizado",
        message: "Descarga inicial de datos completada."
      });
    }
    // Si oldAnalysis existe y alerts.length === 0, modo silencioso (no enviamos notificación)
    
  } catch (error) {
    console.error("No se pudo actualizar el análisis diario", error);
  }
}

// Escuchar mensajes desde el UI para pruebas de desarrollador
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'test_notification') {
    chrome.notifications.create({
      type: "basic",
      iconUrl: ICON_URL,
      title: "¡Alerta de Cambio en FIBRAs! (Test)",
      message: "FMTY14: de HOLD a ACCUMULATE\nDANHOS13: de ACCUMULATE a REDUCE"
    }, (notificationId) => {
      if (chrome.runtime.lastError) {
        console.error("Error al crear notificación:", chrome.runtime.lastError);
        sendResponse({ status: "error", error: chrome.runtime.lastError.message });
      } else {
        console.log("Notificación creada exitosamente:", notificationId);
        sendResponse({ status: "ok", id: notificationId });
      }
    });
    return true; // Mantener el canal de comunicación abierto para la respuesta asíncrona
  }
});