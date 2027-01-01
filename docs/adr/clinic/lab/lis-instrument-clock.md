# LIS instrument clock

Analyzers report their own timestamp. Mythic 18 in the field sends a year of 2029, and that clock cannot be changed. Other instruments can be wrong by more than a day for the same reason.

## Rule

On LIS ingest (`LabRawResult`), compare the analyzer timestamp with `receivedAt` from the connector payload (the moment the connector accepted the frame).

- If the absolute difference is **more than 24 hours**, store the connector receipt time in `observedAt`.
- Keep the analyzer timestamp in `LabRawResult.rawFrame` as `{"deviceObservedAt":"<iso>"}`.
- If the difference is **24 hours or less**, keep the analyzer time in `observedAt` and leave `rawFrame` empty for this purpose.
- A missing analyzer time already falls back to connector receipt and stores nothing extra.
- The rule applies to every instrument. Manual rows are left as entered.
- `receivedAt` on the row stays the database insert time (server receipt). It is not the connector clock.

No new column. Downstream distribution keeps using `observedAt`, so a 2029 date does not become the chart time.

This change is not part of the nightly connector rollout.
