# Low-volume fabrication and assembly options

Checked 30 November 2026. Request **turnkey PCB fabrication plus assembly**, quoting one and two populated units separately. Bare-board prices do not include the 53 parts, double-sided assembly, sourcing attrition, inspection, shipping or tax. No order has been placed and no binding quote obtained.

| Shop | Fit for this project | Cost/quantity facts |
| --- | --- | --- |
| **Seeed Fusion — first quote for one unit** | Explicitly supports one populated board, sources manufacturer MPNs and accepts external distributor parts. | Bare-PCB order starts at five, assembly at one. Ask to populate one or two and return remaining bare boards. Actual BOM procurement/MOQs require review. |
| **JLCPCB Standard — compare for two units** | Supports double-sided assembly; Economic is single-sided and does not fit this board. | Minimum two assembled units. Standard minimum processing size is 70 × 70 mm, so this 40 × 14 mm board needs manufacturer-approved panel/rails. Published double-side setup $51.12 + stencil $16.42 = **$67.54 before all other charges**. This is a fee subtotal, not a board quote. |
| **PCBWay — backup quotation** | Turnkey sourcing and double-sided assembly are offered; suitable footprint capabilities. | Current capabilities page says minimum five units, while an older official Q&A says one was possible. Request a one/two-unit exception explicitly; do not assume it is available or economical. |

My recommendation is to compare Seeed for one and two assembled boards with JLCPCB Standard for two, then choose the **total delivered, reviewed quote**. Neither can honestly be called cheapest before matching this BOM. Sensors and double-sided setup can dominate a tiny prototype's price. Generic “$2 PCB” or low assembly advertisements are not the finished cost of this design.

For JLCPCB, request their panel assistance and a preview; do not scale this board to 70 mm. Confirm that only the requested finished units are populated and what minimum panel quantity applies. For any shop, approve the panel/tab locations and inspection plan before production. The manufacturer must review SGP41 handling, small LGA/DFN solder joints, and sourcing of BME690, SGP41, the exact TPS2553DBVR-1 and Coilcraft inductor.

Use `fabrication/seeed-bom.csv` for Seeed's three-column upload format, or the complete purchasing BOM for procurement review. Use the full manufacturer MPNs; no LCSC matches or substitute parts have been pre-approved. `assembly-positions.csv` uses KiCad millimeters, positive X right and negative Y down; have the assembler confirm rotations and bottom-side interpretation.

Suggested request text:

> Please quote Gas Array Rev C for 1 and 2 fully populated units, turnkey parts sourcing and double-sided SMT assembly. Finished board is 40 × 14 mm, 1.0 mm FR-4, four layers, ENIG preferred, 53 components / 25 unique MPNs. Please include minimum bare-PCB quantity, panel/rails, all setup/stencil/feeder fees, sourcing attrition, optical/X-ray inspection, depanelization, shipping and taxes separately. Please review the attached MANUFACTURING instructions for contamination-sensitive gas sensors, final-pass sensor reflow, no washing, exact component variants, and prototype test requirements. Return excess bare boards and unused expensive parts if practical. No substitutions without approval. Please provide a DFM/panel preview and confirm the pending prototype tests and their price before production.

Sources and order entry:

- [Seeed Fusion order page](https://www.seeedstudio.com/fusion_pcb.html), [current service guide and quantities](https://wiki.seeedstudio.com/Service_for_Fusion_PCB/), [minimum quantity and sourcing FAQ](https://support.seeed.cc/portal/en/kb/articles/seeed-fusion-pcb-assembly-service-quick-questions), [BOM format](https://support.seeed.cc/portal/en/kb/articles/fusion-pcba-specification).
- [JLCPCB assembly capabilities](https://jlcpcb.com/capabilities/pcb-assembly-capabilities), [current fee schedule](https://jlcpcb.com/help/article/pcb-assembly-price), [panel assistance](https://jlcpcb.com/help/article/panelizing-your-pcb-for-assembly), [order page](https://cart.jlcpcb.com/quote).
- [PCBWay assembly quote](https://www.pcbway.com/quotesmt.aspx), [current capabilities/minimum quantity](https://www.pcbway.com/assembly-capabilities.html), [older official one-unit Q&A](https://pcbway.medium.com/pcbway-q-a-003-common-questions-for-pcba-ordering-01-e6acc93f4598).

Prices and procurement availability can change; shipping destination and final component matches are needed for a delivered quote. This comparison is research, not an endorsement of a verified build from these factories.
