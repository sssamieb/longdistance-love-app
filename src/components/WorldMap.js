// Mapa gratuito y sin claves: OpenFreeMap (datos de OpenStreetMap) dibujado con MapLibre
// dentro de un WebView. Mapas vectoriales, nítidos, y pintados con los colores de la app.
import { useEffect, useRef, useState } from 'react';
import { WebView } from 'react-native-webview';
import { C } from '../theme';

const HTML = `<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css"/>
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
<style>
  html,body,#map{margin:0;padding:0;height:100%;background:#F4F1F8}
  .pin-wrap{display:flex;flex-direction:column;align-items:center;pointer-events:none}
  .pin{width:42px;height:42px;border-radius:50%;border:3px solid #fff;box-shadow:0 3px 10px rgba(37,33,59,.25);
       font:800 17px system-ui,sans-serif;display:flex;align-items:center;justify-content:center}
  .pin.stale{filter:grayscale(.85);opacity:.75}
  .pin-name{margin-top:4px;background:#fff;border-radius:10px;padding:2px 9px;font:700 12px system-ui,sans-serif;
       color:${C.text};box-shadow:0 1px 4px rgba(37,33,59,.15);white-space:nowrap}
  .place{display:flex;align-items:center;gap:6px;background:rgba(255,255,255,.95);border-radius:12px;pointer-events:none;
       padding:4px 10px 4px 8px;font:700 12px system-ui,sans-serif;white-space:nowrap;box-shadow:0 1px 4px rgba(37,33,59,.12)}
  .place i{width:8px;height:8px;border-radius:50%}
  body.far .place{display:none}
  .pick{width:18px;height:18px;border-radius:50%;background:${C.primary};border:3px solid #fff;box-shadow:0 2px 8px rgba(37,33,59,.3);pointer-events:none}
  .maplibregl-ctrl-attrib{font-size:9px}
</style></head>
<body><div id="map"></div>
<script>
  var PRIMARY = '${C.primary}';
  function post(o){ if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(o)); }
  var map = new maplibregl.Map({
    container: 'map', style: 'https://tiles.openfreemap.org/styles/liberty',
    center: [0, 20], zoom: 1, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false
  });
  map.touchZoomRotate.disableRotation();

  // Círculo de N metros como polígono (para zonas de lugares y precisión del GPS).
  function circle(lng, lat, meters, props) {
    var pts = [], R = 6371000, d = meters / R, la = lat * Math.PI / 180, lo = lng * Math.PI / 180;
    for (var i = 0; i <= 64; i++) {
      var b = i / 64 * 2 * Math.PI;
      var la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
      var lo2 = lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
      pts.push([lo2 * 180 / Math.PI, la2 * 180 / Math.PI]);
    }
    return { type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [pts] } };
  }
  function el(cls, text){ var d = document.createElement('div'); d.className = cls; if (text != null) d.textContent = text; return d; }
  function tint(id, prop, value){ try { if (map.getLayer(id)) map.setPaintProperty(id, prop, value); } catch (e) {} }

  var ready = false, pending = null, markers = [], fitted = false, lastFocus = null;

  map.on('load', function(){
    // Tonos suaves que combinan con la app
    tint('background', 'background-color', '#F6F3FA');
    tint('water', 'fill-color', '#D9DDF6');
    tint('landuse_residential', 'fill-color', '#EFEAF4');
    tint('park', 'fill-color', '#E4EFDD');
    tint('landcover_grass', 'fill-color', '#E4EFDD');
    tint('landcover_wood', 'fill-color', '#DCEAD5');
    map.addSource('zones', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'zones-fill', type: 'fill', source: 'zones', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['get', 'opacity'] } });
    map.addLayer({ id: 'zones-line', type: 'line', source: 'zones', filter: ['!=', ['get', 'kind'], 'pick'], paint: { 'line-color': ['get', 'color'], 'line-width': ['get', 'width'] } });
    map.addLayer({ id: 'pick-line', type: 'line', source: 'zones', filter: ['==', ['get', 'kind'], 'pick'], paint: { 'line-color': PRIMARY, 'line-width': 2, 'line-dasharray': [3, 3] } });
    ready = true;
    zoomClass();
    if (pending) { window.__update(pending); pending = null; }
    post({ type: 'ready' });
  });
  // Los nombres de lugares solo se ven de cerca (de lejos tapan a los pines).
  function zoomClass(){ document.body.classList.toggle('far', map.getZoom() < 11); }
  map.on('zoom', zoomClass);
  map.on('click', function(e){ post({ type: 'press', lat: e.lngLat.lat, lng: e.lngLat.lng }); });

  function add(node, lng, lat, anchor, offset){
    var m = new maplibregl.Marker({ element: node, anchor: anchor || 'center', offset: offset || [0, 0] }).setLngLat([lng, lat]).addTo(map);
    markers.push(m);
  }

  window.__update = function(s){
    if (!ready) { pending = s; return; }
    markers.forEach(function(m){ m.remove(); }); markers = [];
    var features = [], pts = [];
    (s.places || []).forEach(function(pl){
      var col = pl.color || PRIMARY;
      features.push(circle(pl.lng, pl.lat, pl.radius, { kind: 'place', color: col, opacity: 0.12, width: 1.5 }));
      var lbl = el('place'); lbl.style.color = pl.ink || col;
      var dot = document.createElement('i'); dot.style.background = col;
      lbl.appendChild(dot); lbl.appendChild(document.createTextNode(pl.name));
      add(lbl, pl.lng, pl.lat);
    });
    (s.people || []).forEach(function(p){
      if (p.accuracy) features.push(circle(p.lng, p.lat, p.accuracy, { kind: 'acc', color: p.color, opacity: 0.12, width: 1 }));
      var w = el('pin-wrap'); var d = el('pin' + (p.stale ? ' stale' : ''), p.label);
      d.style.background = p.color; d.style.color = p.ink;
      w.appendChild(d); w.appendChild(el('pin-name', p.name));
      add(w, p.lng, p.lat, 'top', [0, -21]); // el centro del círculo queda sobre la ubicación
      pts.push([p.lng, p.lat]);
    });
    if (s.pick) {
      features.push(circle(s.pick.lng, s.pick.lat, s.pick.radius, { kind: 'pick', color: PRIMARY, opacity: 0.14, width: 2 }));
      add(el('pick'), s.pick.lng, s.pick.lat);
    }
    map.getSource('zones').setData({ type: 'FeatureCollection', features: features });

    function fitAll(){
      if (pts.length > 1) {
        var b = new maplibregl.LngLatBounds(pts[0], pts[0]); pts.forEach(function(p){ b.extend(p); });
        map.fitBounds(b, { padding: 90, maxZoom: 16, duration: 600 });
      } else if (pts.length) map.jumpTo({ center: pts[0], zoom: 15 });
    }
    if (s.focus && s.focus.key !== lastFocus) {
      lastFocus = s.focus.key; fitted = true;
      if (s.focus.fit) fitAll();
      else map.flyTo({ center: [s.focus.lng, s.focus.lat], zoom: s.focus.zoom || 16, duration: 700 });
    } else if (!fitted && pts.length) {
      fitted = true; fitAll();
    }
  };
</script></body></html>`;

/**
 * people: [{ lat, lng, accuracy, color, ink, label, name, stale }]
 * places: [{ lat, lng, radius, name, partner }]  (partner: true = lugar de tu pareja, en amarillo)
 * focus:  { lat, lng, zoom, key } o { fit: true, key }  (cambia `key` para volver a centrar)
 * pick:   { lat, lng, radius }     (para elegir un lugar nuevo)
 */
export default function WorldMap({ people = [], places = [], focus, pick, onPress, style }) {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);
  const payload = JSON.stringify({
    people,
    places: places.map((p) => ({
      lat: p.lat, lng: p.lng, radius: p.radius, name: p.name,
      color: p.partner ? C.partner : C.primary,
      ink: p.partner ? C.partnerInk : C.primaryDark,
    })),
    focus: focus || null,
    pick: pick || null,
  });

  useEffect(() => {
    if (ready) ref.current?.injectJavaScript(`window.__update(${payload}); true;`);
  }, [ready, payload]);

  return (
    <WebView
      ref={ref}
      style={[{ flex: 1, backgroundColor: '#F4F1F8' }, style]}
      originWhitelist={['*']}
      source={{ html: HTML, baseUrl: 'https://longdistance.love.local/' }}
      javaScriptEnabled
      domStorageEnabled
      setSupportMultipleWindows={false}
      onMessage={(e) => {
        let msg;
        try {
          msg = JSON.parse(e.nativeEvent.data);
        } catch {
          return;
        }
        if (msg.type === 'ready') setReady(true);
        else if (msg.type === 'press') onPress?.({ lat: msg.lat, lng: msg.lng });
      }}
    />
  );
}
