/* ====== 設定 ====== */
const RADIUS_M = 30000; // 30km

/* ====== Google Maps ====== */
let map, places, autocomplete, spotMarker = null, hotelMarkers = [];

/* ✅ 端末判定：モバイルは window.open を使わず同一タブ遷移にする */
const isMobile = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
const openUrl = (url) => {
  if (!url) return;
  if (isMobile()) {
    window.location.href = url;                 // ← モバイルはこれが確実
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
};

/* UI: トースト */
const toast = (msg, ms=1600) => {
  const el = document.getElementById('toast');
  el.textContent = msg; el.classList.add('show');
  clearTimeout(el._t); el._t = setTimeout(()=>el.classList.remove('show'), ms);
};

/* 地点選定 → スポット📍→タップでホテル検索 */
function selectLocation(latLng, name, viewport){
  if (viewport) map.fitBounds(viewport);
  else { map.setCenter(latLng); map.setZoom(13); }

  clearHotelMarkers();
  if (!spotMarker) spotMarker = new google.maps.Marker({ map });
  google.maps.event.clearInstanceListeners(spotMarker);
  spotMarker.setPosition(latLng);
  spotMarker.setTitle(name || 'スポット');

  toast('スポットをタップで周辺ホテルを表示');
  spotMarker.addListener('click', () => {
    const center = spotMarker.getPosition();
    spotMarker.setMap(null); spotMarker = null;
    searchHotelsAround(center);
  });
}

/* 候補未選択でもEnterで検索可（テキスト検索フォールバック） */
function textSearchFallback(query){
  if (!query) { toast('場所名を入力してください'); return; }
  places.textSearch({ query, region:'jp' }, (res, status) => {
    if (status === google.maps.places.PlacesServiceStatus.OK && res && res.length){
      const p = res[0];
      selectLocation(p.geometry.location, p.name, p.geometry.viewport);
    } else {
      toast('見つかりませんでした');
    }
  });
}

/* 初期化（Google callback） */
function initMap(){
  const JAPAN_BOUNDS = new google.maps.LatLngBounds(
    new google.maps.LatLng(24.396308, 122.934570), // 与那国島付近
    new google.maps.LatLng(45.551483, 153.986672)  // 択捉島の東端付近
  );

  map = new google.maps.Map(document.getElementById('map'), {
    center: { lat: 36.2048, lng: 138.2529 },
    zoom: 6, // 海外が入らないくらい
    restriction: { latLngBounds: JAPAN_BOUNDS, strictBounds: true }
  });

  places = new google.maps.places.PlacesService(map);

  const input = document.getElementById('search');
  autocomplete = new google.maps.places.Autocomplete(input, {
    fields: ['name','geometry','place_id'],
    componentRestrictions: { country: 'jp' },
  });
  autocomplete.bindTo('bounds', map);

  // 候補選択
  autocomplete.addListener('place_changed', () => {
    const place = autocomplete.getPlace();
    if (!place || !place.geometry) { textSearchFallback(input.value); return; }
    selectLocation(place.geometry.location, place.name, place.geometry.viewport);
  });

  // Enter検索（フォールバック）
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') { ev.preventDefault(); textSearchFallback(input.value); }
  });

  // 任意地点クリックでも開始
  map.addListener('click', (e) => selectLocation(e.latLng, 'スポット'));
}

/* 周辺ホテル検索（30km）→ ピン作成
   ピンを押したら “即” 予約ページ（公式 or Googleマップのホテルページ）を開く。
*/
function searchHotelsAround(centerLatLng){
  toast('周辺ホテルを検索中…');
  places.nearbySearch(
    { location: centerLatLng, radius: RADIUS_M, type: 'lodging' },
    (res, status) => {
      if (status !== google.maps.places.PlacesServiceStatus.OK || !res || !res.length) {
        toast('周辺にホテル情報が見つかりません'); return;
      }
      clearHotelMarkers();

      const items = res.slice(0, 20).filter(p => p.place_id && p.geometry?.location);

      hotelMarkers = items.map(p => {
        const m = new google.maps.Marker({
          map,
          position: p.geometry.location,
          title: p.name
        });
        m.addListener('click', () => openHotelBookingPage(p));
        return m;
      });

      // 表示調整
      const b = new google.maps.LatLngBounds();
      items.forEach(p => b.extend(p.geometry.location));
      map.fitBounds(b);

      toast(`${items.length}件のホテルを表示`);
    }
  );
}

/* 予約ページ（公式サイト優先）を開く ＝ ✅スマホは同一タブ遷移に変更 */
function openHotelBookingPage(placeSummary){
  places.getDetails(
    { placeId: placeSummary.place_id, fields: ['website','url','name'] },
    (d, st) => {
      if (st === google.maps.places.PlacesServiceStatus.OK && d){
        const url = d.website || d.url;
        if (url) { openUrl(url); return; }
      }
      // 取れない場合はGoogle検索へフォールバック
      const q = encodeURIComponent(placeSummary.name || 'hotel');
      openUrl('https://www.google.com/search?q=' + q);
    }
  );
}

/* ユーティリティ */
function clearHotelMarkers(){ hotelMarkers.forEach(m => m.setMap(null)); hotelMarkers = []; }

/* 公開（Google callback用） */
window.initMap = initMap;
