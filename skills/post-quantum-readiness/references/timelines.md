# Timelines

Checked on 2026-12-03. Cite the source with every date in the scorecard. Dates move: if a source has been updated, use the newer date and say so.

| Date | Milestone | Source |
| --- | --- | --- |
| 2024-08-13 | NIST publishes FIPS 203 (ML-KEM), FIPS 204 (ML-DSA) and FIPS 205 (SLH-DSA) | https://www.nist.gov/news-events/news/2024/08/nist-releases-first-3-finalized-post-quantum-encryption-standards |
| 2026-10-27 | NIST IR 8547 final: "NIST will deprecate quantum-vulnerable public-key cryptography after 2030 and disallow its use under NIST standards and guidelines after 2035" | https://csrc.nist.gov/pubs/ir/8547/final |
| 2029 | Cloudflare targets being fully post-quantum secure, including authentication | https://blog.cloudflare.com/post-quantum-roadmap/ |
| 2029 / 2033 | Microsoft: early adoption of quantum-safe capabilities by 2029, complete transition by 2033 | https://www.microsoft.com/en-us/security/blog/2025/08/20/quantum-safe-security-progress-towards-next-generation-cryptography/ |
| After 2030 | Quantum-vulnerable public-key algorithms deprecated (NIST IR 8547) | https://csrc.nist.gov/pubs/ir/8547/final |
| After 2035 | Quantum-vulnerable public-key algorithms disallowed (NIST IR 8547) | https://csrc.nist.gov/pubs/ir/8547/final |

How to use them:

- **Key exchange has no future deadline.** Harvest-now-decrypt-later means traffic recorded today is already at risk if it must stay confidential past the arrival of a quantum computer. Compare the data's confidentiality lifetime with these dates: data that must stay secret past 2030 needs post-quantum key exchange now.
- **Signatures follow the deprecation dates.** A signing key or certificate that must stay trusted past 2030 needs a migration plan; one that must stay trusted past 2035 cannot rely on classical algorithms under NIST guidance.
- US federal systems and their suppliers may have stricter dates (NIST IR 8547 references them, and NSA's CNSA 2.0 sets its own for national security systems). If the user is in that space, ask which framework applies and read it from the primary source instead of quoting dates from memory.
