import assert from "node:assert/strict";
import fs from "node:fs";

const analysisService = fs.readFileSync("lib/services/analysis-service.ts", "utf8");

assert.match(analysisService, /const MAX_ANALYSIS_IMAGES = 10;/);
assert.match(analysisService, /const MAX_ANALYSIS_EDGE = 2048;/);
assert.match(analysisService, /sharp\(source, { limitInputPixels: MAX_ANALYSIS_PIXELS, animated: false }\)\.rotate\(\)/);
assert.match(analysisService, /selectAnalysisAssets\(project\.assets\.filter/);
assert.match(analysisService, /assetIds: analysisAssets\.map/);
assert.doesNotMatch(analysisService, /project\.assets\.slice\(0, 6\)/);
