# Trialnotch

Trialnotch is a verifiable provenance workbench for clinical trial records and medical study protocols, built on Primus zkTLS.

Source code: https://github.com/Safin00050/trialnotch

Live deployment: https://trialnotch.vercel.app

## What Trialnotch does

Trialnotch reads study records straight from the official U.S. NIH ClinicalTrials.gov REST v2 API. Researchers, biotech analysts, medical journalists, and compliance teams can use it to seal official study protocols as cryptographic receipts, spot quiet changes to endpoints or enrollment when a record is checked again against the live NIH data, and export dossiers that are ready to cite in academic or regulatory work.

## How the live architecture works

1. A user enters an NCT identifier, for example NCT04368728.
2. The Trialnotch server loads the full study protocol from the official NIH ClinicalTrials.gov REST v2 API so the workbench can display the phase, status, design, enrollment, sponsor, and outcome details.
3. In parallel, the server asks the Primus zkTLS core SDK, running in proxytls mode, to search the official EMBL EBI Europe PMC REST API for that same NCT identifier over a TLS session that the Primus attestor network witnesses. Europe PMC is the European biomedical literature and citation database run by EMBL EBI, and its search response reports how many indexed publications mention the trial, together with the PubMed identifier, DOI, and title of the top match.
4. The Primus attestor signs the Europe PMC response, and the SDK checks that signature before anything is saved. The attested request URL contains the NCT identifier, and Trialnotch confirms that the query recorded inside the signed response matches the requested trial.
5. Trialnotch builds a receipt from the ClinicalTrials.gov protocol snapshot and the Primus attestation of the Europe PMC citation search, adds a SHA256 digest of the canonical receipt and an HMAC signature, and stores it in the ledger.
6. Anyone can open the receipt on its permanent dossier page or send it to the verification endpoint. Verification recomputes the digest, checks the HMAC, and checks the Primus attestor signature again. If any field was changed after sealing, the receipt is reported as invalid.

Each sealed receipt lists its proof source by name and URL, so a reader can see exactly which endpoint the Primus attestor witnessed. In live mode that source is the Europe PMC search for the NCT identifier. The protocol fields shown in the workbench come from ClinicalTrials.gov and are covered by the receipt digest and HMAC signature.

ClinicalTrials.gov and the NCBI E utilities service currently time out inside the Primus proxytls plain client, which is why the live attestation uses Europe PMC.

When the Primus application credentials are not configured, the server falls back to a preview mode that fetches NIH data directly and seals it with the digest and HMAC only, without a Primus attestation.

## Workbench modules

* **Protocol Seal and Clinical Timeline.** Load any live NIH NCT identifier and review its phase progression, study design, enrollment and completion details, primary outcome measures, lead sponsor, collaborators, and trial locations. Seal a tamper evident receipt and verify it later on its dossier page.

* **Protocol Drift and Cohort Comparator.** Compare two live NIH clinical trials side by side across phase, overall status, enrollment, masking, sponsor, study duration, and primary outcomes. Seal a joint comparison receipt and run drift checks against earlier sealed snapshots.

* **Citation and Regulatory Dossier Export.** Produce AMA journal citations, BibTeX entries, plain text regulatory audit memos, and printable verification certificates that carry the cryptographic proof hashes.

## HTTP API

* `GET /api/health` reports whether live Primus zkTLS mode is active.
* `POST /api/attest` seals a protocol receipt for one NCT identifier.
* `POST /api/compare` seals a comparison receipt for two NCT identifiers.
* `GET /api/receipts` followed by a receipt identifier loads a stored receipt with its verification result.
* `POST /api/verify` checks a receipt and reports whether it is authentic or tampered.

## Configuration

Live Primus zkTLS attestation needs the Primus application ID and the Primus application secret, set as server environment variables in the hosting dashboard. An optional Vercel Blob read and write token lets receipts persist across deployments. Never commit these values to the repository.

## Running locally

```bash
npm install
npm run build
npm run start
```
