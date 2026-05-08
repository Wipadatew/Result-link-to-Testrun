function linkVideosToTestRail() {
  const TESTRAIL_URL = "https://qchang.testrail.io";
  const USERNAME     = "tew.wipada@q-chang.com";
  const API_KEY      = "I9pQ6nuIwf05r9q5F/Fl-U5WhDyO/Woz4dUZg0ho5";
  const RUN_ID       = 3770;
  const FOLDER_ID    = "1qeuUcKE8Bx0DDRkXVUXgWw3wlyck522r";

  const auth = Utilities.base64Encode(USERNAME + ":" + API_KEY);
  const headers = {
    "Authorization": "Basic " + auth,
    "Content-Type": "application/json"
  };

  // ดึงไฟล์จาก Drive
  const folder = DriveApp.getFolderById(FOLDER_ID);
  const files = folder.getFiles();
  const fileMap = {};

  while (files.hasNext()) {
    const file = files.next();
    const matches = [...file.getName().matchAll(/T(\d+)/g)];
    for (const m of matches) {
      fileMap["T" + m[1]] = file.getUrl();
    }
  }

  // ดึง tests จาก Run
  const res = UrlFetchApp.fetch(
    `${TESTRAIL_URL}/index.php?/api/v2/get_tests/${RUN_ID}`,
    { headers }
  );
  const tests = JSON.parse(res.getContentText()).tests;

  tests.forEach(t => {
    const tcId = "T" + t.id;

    // ข้าม Untested, Failed, Testing, Skipped, Passed
    // ยกเว้น Retest (4) ยังต้องวิ่งต่อเพราะรอไฟล์อยู่
    if ([1, 3, 5, 6, 9].includes(t.status_id)) {
      Logger.log(`⏭ Skip ${tcId} (status_id: ${t.status_id})`);
      return;
    }

    // ดึง result ล่าสุดของ TC นี้
    const resultRes = UrlFetchApp.fetch(
      `${TESTRAIL_URL}/index.php?/api/v2/get_results/${t.id}&limit=1`,
      { headers }
    );
    const results = JSON.parse(resultRes.getContentText()).results;
    const latestComment = results.length > 0 ? results[0].comment : "";

    // ถ้ามี Video link หรือ Drive link อยู่แล้ว → ข้ามไม่แตะ
    if (latestComment && (
      latestComment.includes("Video:") ||
      latestComment.includes("drive.google.com")
    )) {
      Logger.log(`⏭ Skip ${tcId} (มี link แล้ว)`);
      return;
    }

    if (fileMap[tcId]) {
      // มีไฟล์ → Passed + แปะ link
      UrlFetchApp.fetch(
        `${TESTRAIL_URL}/index.php?/api/v2/add_result/${t.id}`,
        {
          method: "post",
          headers,
          payload: JSON.stringify({
            status_id: 1,
            comment: "Video: " + fileMap[tcId]
          })
        }
      );
      Logger.log(`✓ Linked ${tcId}`);
    } else {
      // ไม่มีไฟล์ → Retest
      UrlFetchApp.fetch(
        `${TESTRAIL_URL}/index.php?/api/v2/add_result/${t.id}`,
        {
          method: "post",
          headers,
          payload: JSON.stringify({
            status_id: 4
          })
        }
      );
      Logger.log(`✗ Retest ${tcId}`);
    }
  });

  Logger.log("Done!");
}
