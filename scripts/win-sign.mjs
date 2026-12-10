#!/usr/bin/env node
// Windows Authenticode signing via Azure Trusted Signing. Tauri invokes this
// (bundle.windows.signCommand in apps/desktop/src-tauri/tauri.conf.json) once
// per binary it emits — the main Crystal.exe, the crystal-server sidecar, and
// the NSIS installer — passing the file path as the only argument.
//
// Degrades deliberately: when the Azure environment is absent (local/dev
// builds) it logs a warning and exits 0, so `tauri build` on a developer
// machine produces an UNSIGNED build instead of failing. CI must therefore
// never rely on this script to catch a missing secret — the release workflow
// hard-fails in preflight when any Azure value is missing, and verifies every
// artifact with `signtool verify` after the build.
//
// Requires trusted-signing-cli on PATH (the release workflow installs the
// pinned 0.9.0) and the Microsoft.Trusted.Signing.Client dlib seeded under
// ~/.trusted-signing-cli/lib (also done by the workflow, SHA-256-verified).

import { spawnSync } from "node:child_process";

const requiredEnvironment = [
  "AZURE_TENANT_ID",
  "AZURE_CLIENT_ID",
  "AZURE_CLIENT_SECRET",
  "AZURE_SIGNING_ENDPOINT",
  "AZURE_SIGNING_ACCOUNT",
  "AZURE_SIGNING_PROFILE",
];

const missingEnvironment = requiredEnvironment.filter(
  (name) => !process.env[name]?.trim(),
);

if (missingEnvironment.length > 0) {
  console.log(
    `Windows signing skipped; missing Azure Trusted Signing environment: ${missingEnvironment.join(", ")}`,
  );
  process.exit(0);
}

const [file] = process.argv.slice(2);
if (!file) {
  console.error("Windows signing failed: no file path was provided by Tauri.");
  process.exit(1);
}

const result = spawnSync(
  "trusted-signing-cli",
  [
    "--endpoint",
    process.env.AZURE_SIGNING_ENDPOINT,
    "--account",
    process.env.AZURE_SIGNING_ACCOUNT,
    "--certificate",
    process.env.AZURE_SIGNING_PROFILE,
    "--fd",
    "SHA256",
    "--tr",
    "http://timestamp.acs.microsoft.com",
    "--td",
    "SHA256",
    file,
  ],
  { stdio: "inherit" },
);

if (result.error) {
  console.error(`Windows signing failed: ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 1);
