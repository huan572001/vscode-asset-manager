#!/usr/bin/env node

const fs = require("node:fs/promises");
const path = require("node:path");

const { AssetSimilarityService } = require("../out/application/AssetSimilarityService.js");
const { FileSystemAssetRepository } = require("../out/infrastructure/FileSystemAssetRepository.js");

const passSimilarityThreshold = Number(process.env.ASSET_REGRESSION_PASS_SIMILARITY ?? "0.99");
const defaultReportDirectory = path.join(process.cwd(), "reports", "asset-self-match");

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

async function latestSelfMatchReport() {
  const entries = await fs.readdir(defaultReportDirectory, { withFileTypes: true });
  const reports = entries
    .filter((entry) => entry.isFile() && /^self-match-audit-.*\.json$/.test(entry.name))
    .map((entry) => path.join(defaultReportDirectory, entry.name))
    .sort();

  if (reports.length === 0) {
    throw new Error(`No self-match audit report found in ${defaultReportDirectory}`);
  }

  return reports[reports.length - 1];
}

function round(value) {
  return Number(value.toFixed(6));
}

function percent(numerator, denominator) {
  return denominator === 0 ? 0 : round((numerator / denominator) * 100);
}

function toTopResult(match) {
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

async function main() {
  const reportPath = path.resolve(argValue("--report", await latestSelfMatchReport()));
  const report = JSON.parse(await fs.readFile(reportPath, "utf8"));
  const reportIndexPath = report.input?.indexPath;
  const indexPath = argValue("--index", reportIndexPath);
  if (!indexPath) {
    throw new Error(`Report does not include input.indexPath: ${reportPath}`);
  }

  const failures = Array.isArray(report.failures) ? report.failures : [];
  const projectRoot = indexPath === reportIndexPath
    ? report.input?.projectRoot ?? path.dirname(path.dirname(indexPath))
    : path.dirname(path.dirname(indexPath));
  const repository = new FileSystemAssetRepository(projectRoot);
  const assets = await readAssets(indexPath, repository);
  const assetByPath = new Map(assets.map((asset) => [asset.path, asset]));
  const similarityService = new AssetSimilarityService(repository);
  const remainingFailures = [];

  for (const failure of failures) {
    const expected = assetByPath.get(failure.expectedAsset?.path) ?? failure.expectedAsset;
    if (!expected?.absolutePath || !expected?.path) {
      remainingFailures.push({
        assetPath: failure.assetPath,
        reason: "Failure entry does not include expected asset path."
      });
      continue;
    }

    const matches = await similarityService.findSimilar(expected.absolutePath, assets, 10);
    const top1 = matches[0];
    const expectedMatch = matches.find((match) => match.asset.path === expected.path);
    const passed = Boolean(
      top1 &&
      top1.asset.path === expected.path &&
      expectedMatch &&
      expectedMatch.similarity >= passSimilarityThreshold
    );

    if (!passed) {
      remainingFailures.push({
        assetPath: expected.path,
        expectedSimilarity: expectedMatch ? round(expectedMatch.similarity) : null,
        actualTopResult: toTopResult(top1),
        top10: matches.map((match, index) => ({
          rank: index + 1,
          ...toTopResult(match)
        })),
        reason: !top1
          ? "No result was returned."
          : top1.asset.path !== expected.path
            ? "Expected asset is not TOP 1."
            : `Expected asset similarity is below ${passSimilarityThreshold}.`
      });
    }
  }

  const total = failures.length;
  const failCount = remainingFailures.length;
  const passCount = total - failCount;
  const summary = {
    totalRegressionCases: total,
    passCount,
    failCount,
    top1AccuracyPercent: percent(passCount, total)
  };

  console.log(`Regression source report: ${reportPath}`);
  console.log(`Total regression cases: ${summary.totalRegressionCases}`);
  console.log(`Pass count: ${summary.passCount}`);
  console.log(`Fail count: ${summary.failCount}`);
  console.log(`Top1 Accuracy: ${summary.top1AccuracyPercent}%`);

  if (remainingFailures.length > 0) {
    console.log("Remaining failures:");
    console.log(JSON.stringify(remainingFailures, null, 2));
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

async function readAssets(indexPath, repository) {
  try {
    const index = JSON.parse(await fs.readFile(indexPath, "utf8"));
    return Array.isArray(index.assets) ? index.assets : [];
  } catch (error) {
    if (error?.code !== "ENOENT") {
      throw error;
    }

    const result = await repository.scan(["public/assets"]);
    return result;
  }
}
