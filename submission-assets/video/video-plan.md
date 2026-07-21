# Video scene plan

The video uses the strongest available evidence for each claim. Product claims use the exact released extension with synthetic data. Engineering claims use public prompts, commits, measurements, tests, and a fresh test run. It does not simulate Codex producing code because that would look convincing without proving much.

| Scene | Visual evidence                                         | Why this form                                                        |
| ----- | ------------------------------------------------------- | -------------------------------------------------------------------- |
| 01    | Silent Tabnotes title card                              | Gives the viewer a clean start before narration                      |
| 02    | Synthetic tab cards accumulating to 100+                | Explains the personal problem without exposing a real profile        |
| 03    | Real v0.1.1 table recording                             | Shows the product before describing details                          |
| 04    | Real search typed into the extension                    | Proves Notes and Tags are searchable                                 |
| 05    | Real close and reopen sequence                          | Proves context survives closure                                      |
| 06    | Real recovery flow with unique and ambiguous records    | Demonstrates the conservative recovery choice directly               |
| 07    | Real local export controls                              | Supports the privacy and portability claim                           |
| 08    | Public prompt, session ID, commits, and source search   | Shows how Codex was used and that the extension itself has no AI API |
| 09    | Product invariants paired with their real test names    | Connects design decisions to deterministic checks                    |
| 10    | Recorded 5,000-row before/after measurements            | Makes the performance work legible in seconds                        |
| 11    | Public commits, regression test, and fresh 128-test run | Shows the demo found and fixed a real defect                         |
| 12    | Silent Tabnotes title card                              | Ends as quietly as the video began                                   |

The product scenes use direct cuts. Dissolves are limited to four context changes. The final MP4 embeds `captions.srt` as a selectable English subtitle track.
