#!/usr/bin/env node

const fs = require("node:fs/promises");
const path = require("node:path");
const { performance } = require("node:perf_hooks");

const { AssetSimilarityService } = require("../out/application/AssetSimilarityService.js");
const { FileSystemAssetRepository } = require("../out/infrastructure/FileSystemAssetRepository.js");

const defaultIndexPath = "/Users/huanlai/Develop/wikex/FE/duplicate-FE/branch2/fe-exchange-frontend/.asset-manager/index.json";
const similarityThreshold = Number(process.env.ASSET_SELF_MATCH_THRESHOLD ?? "0.9");
const passSimilarityThreshold = Number(process.env.ASSET_SELF_MATCH_PASS_SIMILARITY ?? "0.99");
const reportRoot = path.join(process.cwd(), "reports", "asset-self-match");

function argValue(name, fallback) {
  const prefix = `${name}=`;
  const inline = process.argv.find((arg) => arg.startsWith(prefix));
  if (inline) {
    return inline.slice(prefix.length);
  }

  const index = process.argv.indexOf(name);
  if (index >= 0 && process.argv[index + 1]) {
    return process.argv[index + 1];
  }

  return fallback;
}

function round(value) {
  return Number(value.toFixed(6));
}

function percent(numerator, denominator) {
  return denominator === 0 ? 0 : round((numerator / denominator) * 100);
}

function rankOf(matches, expectedPath) {
  const index = matches.findIndex((match) => match.asset.path === expectedPath);
  return index >= 0 ? index + 1 : null;
}

function toResult(match) {
  if (!match) {
    return null;
  }

  return {
    path: match.asset.path,
    absolutePath: match.asset.absolutePath,
    filename: match.asset.filename,
    fileType: match.asset.fileType,
    similarity: round(match.similarity),
    reason: match.reason
  };
}

function classifyFailure({ expected, actualTop, expectedMatch, expectedRank, foundInCheckResults }) {
  if (!foundInCheckResults) {
    return expectedMatch
      ? `Expected asset only ranked #${expectedRank} or below threshold-limited results.`
      : "Expected asset was not returned by similarity search.";
  }

  if (!actualTop) {
    return "No result was returned.";
  }

  if (actualTop.asset.path !== expected.path) {
    return `Another asset ranked higher than expected asset. Expected rank: #${expectedRank}.`;
  }

  if (actualTop.similarity < passSimilarityThreshold) {
    return `Expected asset similarity ${round(actualTop.similarity)} is below required ${passSimilarityThreshold}.`;
  }

  return "Unknown failure.";
}

function markdownTableRows(rows) {
  return rows.map((row) => `| ${row.map((cell) => String(cell).replaceAll("|", "\\|")).join(" | ")} |`).join("\n");
}

function buildMarkdown(report) {
  const summary = report.summary;
  const failureRows = report.failures.map((failure) => [
    failure.assetPath,
    failure.actualTopResult?.path ?? "-",
    failure.expectedSimilarity ?? "-",
    failure.expectedRank ?? "-",
    failure.reason
  ]);

  const lines = [
    "# Asset Manager Self-Match Audit",
    "",
    `- Index: \`${report.input.indexPath}\``,
    `- Project root: \`${report.input.projectRoot}\``,
    `- Generated at: ${report.generatedAt}`,
    `- Runtime: ${round(report.runtimeMs / 1000)}s`,
    `- Similarity threshold: ${report.input.similarityThreshold}`,
    `- Pass similarity threshold: ${report.input.passSimilarityThreshold}`,
    "",
    "## Summary",
    "",
    `- Total assets: ${summary.totalAssets}`,
    `- Found assets: ${summary.foundAssets}`,
    `- Missing assets: ${summary.missingAssets}`,
    `- Recognition rate: ${summary.recognitionRatePercent}%`,
    `- Top1 Accuracy: ${summary.top1AccuracyPercent}%`,
    `- Top3 Accuracy: ${summary.top3AccuracyPercent}%`,
    `- Self-match pass count: ${summary.passCount}`,
    `- Self-match fail count: ${summary.failCount}`,
    "",
    "## Conclusion",
    "",
    report.conclusion,
    "",
    "## Failures",
    ""
  ];

  if (failureRows.length === 0) {
    lines.push("No failures.");
  } else {
    lines.push("| Asset path | Actual top result | Expected similarity | Expected rank | Reason |");
    lines.push("| --- | --- | ---: | ---: | --- |");
    lines.push(markdownTableRows(failureRows));
    lines.push("");
    lines.push("## Failure Top 10 Details");
    lines.push("");

    for (const failure of report.failures) {
      lines.push(`### ${failure.assetPath}`);
      lines.push("");
      lines.push(`Reason: ${failure.reason}`);
      lines.push("");
      lines.push("| Rank | Path | Similarity | Reason |");
      lines.push("| ---: | --- | ---: | --- |");
      lines.push(markdownTableRows(failure.top10.map((match) => [
        match.rank,
        match.path,
        match.similarity,
        match.reason
      ])));
      lines.push("");
    }
  }

  return `${lines.join("\n")}\n`;
}

async function main() {
  const indexPath = path.resolve(argValue("--index", defaultIndexPath));
  const raw = await fs.readFile(indexPath, "utf8");
  const index = JSON.parse(raw);
  const assets = Array.isArray(index.assets) ? index.assets : [];
  const projectRoot = path.dirname(path.dirname(indexPath));
  const repository = new FileSystemAssetRepository(projectRoot);
  const similarityService = new AssetSimilarityService(repository);
  const startedAt = performance.now();
  const results = [];
  const failures = [];

  for (let i = 0; i < assets.length; i += 1) {
    const asset = assets[i];
    const matches = await similarityService.findSimilar(asset.absolutePath, assets, Number.POSITIVE_INFINITY);
    const checkResults = matches
      .filter((match) => match.similarity >= similarityThreshold)
      .sort((left, right) => right.similarity - left.similarity)
      .slice(0, 20);
    const expectedRank = rankOf(matches, asset.path);
    const expectedMatch = expectedRank ? matches[expectedRank - 1] : undefined;
    const foundInCheckResults = checkResults.some((match) => match.asset.path === asset.path);
    const top1 = matches[0];
    const top3 = matches.slice(0, 3);
    const actualTopResult = toResult(top1);
    const expectedSimilarity = expectedMatch ? round(expectedMatch.similarity) : null;
    const higherThanExpected = expectedMatch
      ? matches
          .slice(0, Math.max(0, expectedRank - 1))
          .map((match, index) => ({ rank: index + 1, ...toResult(match) }))
      : matches.slice(0, 10).map((match, index) => ({ rank: index + 1, ...toResult(match) }));
    const passed = Boolean(
      foundInCheckResults &&
      top1 &&
      top1.asset.path === asset.path &&
      expectedMatch &&
      expectedMatch.similarity >= passSimilarityThreshold
    );
    const result = {
      assetPath: asset.path,
      absolutePath: asset.absolutePath,
      fileType: asset.fileType,
      foundInCheckResults,
      expectedRank,
      expectedSimilarity,
      top1: actualTopResult,
      top3: top3.map((match, index) => ({ rank: index + 1, ...toResult(match) })),
      passed
    };
    results.push(result);

    if (!passed) {
      failures.push({
        assetPath: asset.path,
        expectedAsset: {
          path: asset.path,
          absolutePath: asset.absolutePath,
          filename: asset.filename,
          fileType: asset.fileType
        },
        actualTopResult,
        expectedRank,
        expectedSimilarity,
        foundInCheckResults,
        higherThanExpected,
        reason: classifyFailure({
          expected: asset,
          actualTop: top1,
          expectedMatch,
          expectedRank,
          foundInCheckResults
        }),
        top10: matches.slice(0, 10).map((match, index) => ({ rank: index + 1, ...toResult(match) }))
      });
    }

    if ((i + 1) % 50 === 0 || i + 1 === assets.length) {
      process.stdout.write(`Checked ${i + 1}/${assets.length}\n`);
    }
  }

  const totalAssets = assets.length;
  const foundAssets = results.filter((result) => result.foundInCheckResults).length;
  const top1Count = results.filter((result) => result.top1?.path === result.assetPath).length;
  const top3Count = results.filter((result) => result.top3.some((match) => match.path === result.assetPath)).length;
  const passCount = results.filter((result) => result.passed).length;
  const runtimeMs = performance.now() - startedAt;
  const report = {
    generatedAt: new Date().toISOString(),
    input: {
      indexPath,
      projectRoot,
      indexGeneratedAt: index.generatedAt,
      similarityThreshold,
      passSimilarityThreshold
    },
    runtimeMs: round(runtimeMs),
    summary: {
      totalAssets,
      foundAssets,
      missingAssets: totalAssets - foundAssets,
      recognitionRatePercent: percent(foundAssets, totalAssets),
      top1AccuracyPercent: percent(top1Count, totalAssets),
      top3AccuracyPercent: percent(top3Count, totalAssets),
      passCount,
      failCount: totalAssets - passCount
    },
    conclusion: passCount === totalAssets
      ? "PASS: Extension đạt 100% self-match accuracy theo tiêu chí asset gốc phải TOP 1 với similarity >= 0.99."
      : "FAIL: Extension không đạt 100% self-match accuracy. Xem danh sách lỗi để biết asset fail và nguyên nhân.",
    failures,
    results
  };

  await fs.mkdir(reportRoot, { recursive: true });
  const stamp = new Date().toISOString().replaceAll(":", "-").replace(/\.\d+Z$/, "Z");
  const jsonPath = path.join(reportRoot, `self-match-audit-${stamp}.json`);
  const markdownPath = path.join(reportRoot, `self-match-audit-${stamp}.md`);
  await fs.writeFile(jsonPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  await fs.writeFile(markdownPath, buildMarkdown(report), "utf8");

  console.log(`JSON report: ${jsonPath}`);
  console.log(`Markdown report: ${markdownPath}`);
  console.log(JSON.stringify(report.summary, null, 2));

  if (report.summary.failCount > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
