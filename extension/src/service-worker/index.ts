/// <reference types="chrome"/>

// Abrir el Side Panel al hacer clic en el ícono de la extensión
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error) => console.error(error));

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
    const json = await res.json();
    
    // Comparar logic (V2) - por ahora solo guardamos local y notificamos si hay éxito
    await chrome.storage.local.set({ daily_analysis: json });

    chrome.notifications.create({
      type: "basic",
      iconUrl: "128.png",
      title: "Análisis FIBRAs actualizado",
      message: "Ya puedes consultar las señales de hoy."
    });
  } catch (error) {
    console.error("No se pudo actualizar el análisis diario", error);
  }
}