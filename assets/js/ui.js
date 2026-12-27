/* Piezas comunes de la interfaz. */
import { $, esc } from "./util.js";

export const body = $("pbody");

export function toast(msg, undo) {
    const t = $("toast");
    t.innerHTML = `<span>${esc(msg)}</span>` + (undo ? '<button id="undo">Deshacer</button>' : "");
    t.hidden = false;
    clearTimeout(t._h);
    t._h = setTimeout(() => t.hidden = true, 3000);
    if (undo)
        $("undo").onclick = () => {
            undo();
            t.hidden = true;
        };
}
