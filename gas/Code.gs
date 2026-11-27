/**
 * 리듬 반주 만들기 — 제출 저장 서버 (구글 앱스 스크립트)
 * 학생 화면에서 보낸 리듬을 저장하고, 교사 화면이 불러갈 수 있게 합니다.
 * 데이터는 이 스크립트의 '스크립트 속성'에 저장됩니다. (별도 시트 필요 없음)
 */

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || "list";
  if (action === "list") return json_({ ok: true, data: read_() });
  return json_({ ok: false, error: "unknown action" });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var a = JSON.parse(e.postData.contents);
    var all = read_();
    var g = String(a.group);

    if (a.action === "reset") {
      all = {};
    } else if (a.action === "savePair") {
      if (!valid_(a.cells, 16) || (a.pair !== "가" && a.pair !== "나")) return json_({ ok: false, error: "bad data" });
      all[g] = all[g] || { pairs: {}, submitted: null };
      all[g].pairs[a.pair] = { cells: a.cells, inst: String(a.inst).slice(0, 20), ts: Date.now() };
    } else if (a.action === "submit") {
      if (!a.bars || a.bars.length !== 4 || !a.bars.every(function (b) { return valid_(b, 8); })) return json_({ ok: false, error: "bad data" });
      all[g] = all[g] || { pairs: {}, submitted: null };
      all[g].submitted = {
        bars: a.bars,
        insts: (a.insts || []).slice(0, 4).map(function (x) { return String(x).slice(0, 20); }),
        ts: Date.now(),
      };
    } else {
      return json_({ ok: false, error: "unknown action" });
    }
    PropertiesService.getScriptProperties().setProperty("data", JSON.stringify(all));
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function read_() {
  var s = PropertiesService.getScriptProperties().getProperty("data");
  return s ? JSON.parse(s) : {};
}

function valid_(cells, len) {
  return typeof cells === "string" && cells.length === len && /^[01]+$/.test(cells);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
