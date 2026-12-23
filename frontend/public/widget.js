/* Botón de reservas de Hostelar para la web del hotel.
   <script src="https://hostelar.corexit.tech/widget.js" data-hotel="mi-hotel" async></script>
   Opcionales: data-text="Reservar", data-color="#0f766e", data-position="left|right|none".
   Cualquier elemento con el atributo data-hostelar también abre las reservas. */
(function () {
  var s = document.currentScript || document.querySelector('script[data-hotel][src*="widget.js"]')
  if (!s || !s.dataset.hotel || window.Hostelar) return
  var base = new URL(s.src).origin, url = base + '/reservar/' + encodeURIComponent(s.dataset.hotel), box, before
  function close() { if (!box) return; box.remove(); box = null; document.documentElement.style.overflow = ''; if (before && before.focus) before.focus() }
  function open() {
    if (box) return
    before = document.activeElement
    box = document.createElement('div')
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Reservar')
    box.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center'
    var card = document.createElement('div')
    card.style.cssText = 'position:relative;width:min(520px,100%);height:min(780px,100%);background:#fff;border-radius:' + (innerWidth > 560 ? '16px' : '0') + ';overflow:hidden'
    var f = document.createElement('iframe')
    f.src = url; f.title = 'Reservar'; f.style.cssText = 'width:100%;height:100%;border:0;display:block'
    var x = document.createElement('button')
    x.type = 'button'; x.setAttribute('aria-label', 'Cerrar'); x.textContent = '×'
    x.style.cssText = 'position:absolute;top:10px;right:10px;width:40px;height:40px;border-radius:50%;border:0;background:#111;color:#fff;font:24px/40px sans-serif;padding:0;cursor:pointer'
    x.onclick = close
    box.onclick = function (e) { if (e.target === box) close() }
    card.appendChild(f); card.appendChild(x); box.appendChild(card); document.body.appendChild(box)
    document.documentElement.style.overflow = 'hidden'; x.focus()
  }
  window.Hostelar = { open: open, close: close }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close() })
  document.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('[data-hostelar]'); if (t) { e.preventDefault(); open() } })
  function button() {
    if (s.dataset.position === 'none' || document.querySelector('[data-hostelar]')) return
    var b = document.createElement('button')
    b.type = 'button'; b.textContent = s.dataset.text || 'Reservar'; b.onclick = open
    b.style.cssText = 'position:fixed;bottom:20px;' + (s.dataset.position === 'left' ? 'left' : 'right') + ':20px;z-index:2147483000;border:0;border-radius:999px;padding:14px 26px;font:600 16px system-ui,sans-serif;color:#fff;cursor:pointer;box-shadow:0 6px 24px rgba(0,0,0,.25);background:' + (s.dataset.color || '#111')
    document.body.appendChild(b)
    if (!s.dataset.color) fetch(base + '/api/directory/' + encodeURIComponent(s.dataset.hotel) + '/').then(function (r) { return r.json() }).then(function (d) { if (d.brand) b.style.background = d.brand.primary_color }).catch(function () {})
  }
  if (document.body) button(); else document.addEventListener('DOMContentLoaded', button)
})()
