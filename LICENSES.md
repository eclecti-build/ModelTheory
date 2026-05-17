# License Scope

This repository contains several artifact classes. The root `LICENSE` file applies to the MIT-licensed software portions of the project, but not every research artifact has the same downstream terms.

| Artifact | Path | License / terms |
|---|---|---|
| Web app, scripts, tests, configuration, and source utilities | `src/**`, `scripts/**`, root config files | MIT License. |
| Generated exhibit source and local exhibit assets | `public/exhibits/**` | MIT License unless an individual file or sidecar notice says otherwise. External assets loaded at runtime, such as CDN fonts or libraries, retain their upstream licenses. |
| Dataset records, statistics, prompt-condition cards, and provenance summaries | `dataset/**` | Creative Commons Attribution 4.0 International (CC BY 4.0). |
| Paper text, paper figures, and research prose | `paper/**`, research narrative in `docs/**` | CC BY 4.0 unless a submitted publication record states different terms. |
| npm dependencies and browser-loaded third-party libraries | `package-lock.json`, CDN URLs recorded in dataset fields or exhibit source | Their own upstream licenses. They are not relicensed by this repository. |

## Attribution

If you use the code, retain the MIT copyright and permission notice.

If you use the dataset or paper materials, cite Model Theory and provide attribution consistent with CC BY 4.0. Citation metadata is maintained in `CITATION.cff`.

## Release Audit Notes

The generated exhibits are included as research artifacts. Before a formal archival release, review local non-generated assets in `public/exhibits/**` for third-party provenance and add sidecar notices where needed.

The raw agent logs and full batch manifests are large and may be distributed outside this git repository. Public releases should include stable archive URLs, checksums, and a description of which `.batch/` artifacts were included.
