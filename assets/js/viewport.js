/* App instalada en iOS: la clase "standalone" activa en app.css la altura de pantalla completa,
   porque ahí 100vh no coincide con la pantalla real. */
const isStandalone = () => navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;

function fitViewport() { document.documentElement.classList.toggle("standalone", isStandalone()); }
fitViewport();
addEventListener("load", () => setTimeout(fitViewport, 500));
addEventListener("orientationchange", () => setTimeout(fitViewport, 300));
matchMedia("(display-mode: standalone)").addEventListener("change", fitViewport);
