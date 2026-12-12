# UAT — ERA Lab Connector 0.5.1

Field check on a laboratory PC against the nightly clinic. Not a GA sign-off.

1. Open Lövhə on a past day. The toolbar shows `dd.mm.yyyy — Bu gün` and the list includes receipts from that day through today. A Mythic packet whose hardware clock is 2029 still appears on the day the connector received it.
2. Sort Lövhə by patient name and by test count. The arrow on the header flips.
3. Open a patient who has an unordered analyzer row and a completed panel with a stored value. The unordered row shows name, value, unit, device, and time. The completed panel is dimmed, badged closed, and has no send button.
4. Link a row to an order. The dropdown lists open orders from earlier days. A patient with none shows the empty sentence.
5. Uyğunsuz badge, footer Diqqət, and Açıq count match. Testlər reads recognized/total.
6. A Finecare Total IgE packet that sends code `70` is recognized as `IGE-TOT` after the device code map is applied. A Mindray `AST/ALT` line stays ignored; AST and ALT stay separate.
7. After clinic restart, `lis_profile_template` has the built-in catalog rows. `lis_device` and `lis_code_map` stay empty until a connector device exists.
