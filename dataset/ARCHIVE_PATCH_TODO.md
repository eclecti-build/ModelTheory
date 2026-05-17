# Archive Patch TODO

Once the Zenodo deposit is published, apply the following edits to the four reference
files listed below. Do not apply them before the real DOI and URL are known.

Each entry shows the file path, the exact current line to replace, and the proposed
replacement text (with the real values substituted for the placeholders).

---

## 1. `dataset/RELEASE_NOTES.md`

**File:** `/dataset/RELEASE_NOTES.md`

**Current line (line 82):**
```
Agent execution logs (~239 MB) are intended to be archived separately on Zenodo or an equivalent long-term archive before formal release. Each batch manifest item includes a `logFile` path and `preambleHash` for traceability.
```

**Proposed replacement:**
```
Agent execution logs (~239 MB) are archived on Zenodo. DOI: __ZENODO_DOI__ (<__ZENODO_URL__>). Tarball SHA-256: `__TARBALL_SHA256__`. Archive version: __ARCHIVE_VERSION__. Each batch manifest item includes a `logFile` path and `preambleHash` for traceability. See `dataset/ARCHIVE.md` for verification and re-archival instructions.
```

---

## 2. `dataset/provenance/README.md`

**File:** `/dataset/provenance/README.md`

**Current line (line 31, "Agent Execution Logs" section, first bullet):**
```
- Intended to be archived separately on Zenodo or an equivalent long-term archive before formal release
```

**Proposed replacement:**
```
- Archived on Zenodo: DOI __ZENODO_DOI__ (<__ZENODO_URL__>), tarball SHA-256 `__TARBALL_SHA256__`, archive version __ARCHIVE_VERSION__
```

---

## 3. `LICENSES.md`

**File:** `/LICENSES.md`

**Current line (line 23, "Release Audit Notes" section, last sentence):**
```
The raw agent logs and full batch manifests are large and may be distributed outside this git repository. Public releases should include stable archive URLs, checksums, and a description of which `.batch/` artifacts were included.
```

**Proposed replacement:**
```
The raw agent logs and full batch manifests are distributed outside this git repository. The archive is on Zenodo at __ZENODO_URL__ (DOI: __ZENODO_DOI__, SHA-256: `__TARBALL_SHA256__`). See `dataset/ARCHIVE.md` for the full contents list and verification steps.
```

---

## 4. `SECURITY.md`

**File:** `/SECURITY.md`

**Current line (line 42, last bullet under "Also verify:"):**
```
- Any separately archived logs or manifests have stable URLs and checksums.
```

**Proposed replacement:**
```
- Separately archived logs and manifests are published on Zenodo (DOI: __ZENODO_DOI__, SHA-256: `__TARBALL_SHA256__`). See `dataset/ARCHIVE.md`.
```

---

## Placeholder reference

| Placeholder | Where to get the value |
|---|---|
| `__ZENODO_DOI__` | Zenodo deposit page after publishing (e.g., `10.5281/zenodo.XXXXXXX`) |
| `__ZENODO_URL__` | Full Zenodo URL (e.g., `https://zenodo.org/records/XXXXXXX`) |
| `__TARBALL_SHA256__` | Hex digest from `model-theory-logs-v<version>.tar.gz.sha256` (printed as "Tarball SHA" by `archive-logs.mjs`) |
| `__ARCHIVE_VERSION__` | Version string used when creating the tarball (e.g., `0.1.0`) |
