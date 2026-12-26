import { EMAIL_BRAND } from '@/email/brand'

/** Print-first A4 stylesheet for the commerce invoice sheet. */
export function invoiceDocumentCss(): string {
  return `
:root {
  --deep: ${EMAIL_BRAND.deepBurgundy};
  --oxblood: ${EMAIL_BRAND.oxblood};
  --burgundy: ${EMAIL_BRAND.burgundy};
  --warm-burgundy: ${EMAIL_BRAND.warmBurgundy};
  --muted-burgundy: ${EMAIL_BRAND.mutedBurgundy};
  --ivory: ${EMAIL_BRAND.warmIvory};
  --champagne: ${EMAIL_BRAND.champagne};
  --ink: ${EMAIL_BRAND.ink};
  --muted: ${EMAIL_BRAND.secondary};
  --border: ${EMAIL_BRAND.border};
  --card: ${EMAIL_BRAND.card};
  --panel: ${EMAIL_BRAND.giftAccent};
  --strip: ${EMAIL_BRAND.surfaceTint};
  --page-x: 18mm;
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  background: var(--ivory);
  color: var(--ink);
  font-family: 'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, Arial, sans-serif;
  font-weight: 400;
  font-size: 12.5px;
  line-height: 1.5;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
  color-adjust: exact;
  font-synthesis: none;
}
[hidden] { display: none !important; }
.sl-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  justify-content: center;
  padding: 14px 16px;
  background: var(--card);
  border-bottom: 1px solid var(--border);
  position: sticky;
  top: 0;
  z-index: 2;
}
.sl-btn {
  display: inline-block;
  padding: 9px 18px;
  background: var(--burgundy);
  color: #fff;
  text-decoration: none;
  font-size: 13px;
  font-weight: 500;
  border-radius: 2px;
}
.sl-btn-ghost {
  background: transparent;
  color: var(--burgundy);
  border: 1px solid var(--burgundy);
}
.sheet {
  width: 210mm;
  min-height: 297mm;
  margin: 24px auto 48px;
  background: var(--card);
  box-shadow: 0 12px 40px rgba(28, 4, 10, 0.07);
  color: var(--ink);
}
.mast {
  padding: 16mm var(--page-x) 11mm;
  background: var(--ivory);
  border-bottom: 1px solid var(--champagne);
}
.brand {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 22px;
}
.logo {
  display: block;
  width: 148px;
  height: auto;
}
.seller {
  text-align: end;
  font-size: 12px;
  line-height: 1.45;
}
.seller-name {
  font-weight: 600;
  letter-spacing: 0.16em;
  font-size: 11px;
  color: var(--deep);
}
.seller-note {
  color: var(--muted);
  font-weight: 300;
  margin-top: 4px;
}
.doc-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 24px;
}
.doc-title {
  margin: 0;
  font-size: 32px;
  font-weight: 300;
  color: var(--deep);
  letter-spacing: -0.02em;
  line-height: 1.1;
}
.status-pill {
  display: inline-block;
  font-size: 11px;
  font-weight: 500;
  padding: 5px 11px;
  border: 1px solid var(--border);
  color: var(--muted);
  white-space: nowrap;
}
.sheet[data-status="paid"] .status-pill {
  background: var(--deep);
  color: #fff;
  border-color: var(--deep);
}
.sheet[data-status="partial"] .status-pill {
  background: transparent;
  color: var(--warm-burgundy);
  border-color: var(--champagne);
}
.sheet[data-status="unpaid"] .status-pill {
  background: transparent;
  color: var(--muted);
  border-color: var(--border);
}
.meta {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 12px 18px;
  margin-top: 22px;
}
.meta-item .k {
  display: block;
  font-size: 10px;
  font-weight: 500;
  color: var(--muted);
  margin-bottom: 3px;
}
.meta-item .v {
  font-weight: 500;
  color: var(--deep);
  font-size: 13px;
}
.content { padding: 8mm var(--page-x) 14mm; }
.parties {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 18px;
  margin-bottom: 8mm;
}
.party {
  padding: 14px 16px;
  background: var(--panel);
  border-inline-start: 3px solid var(--champagne);
}
.party h2 {
  margin: 0 0 8px;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.12em;
  color: var(--burgundy);
}
.party .name {
  font-size: 15px;
  font-weight: 500;
  color: var(--deep);
}
.party .contact {
  margin-top: 4px;
  font-size: 13px;
  color: var(--ink);
  overflow-wrap: anywhere;
  word-break: normal;
}
.party .name { overflow-wrap: anywhere; word-break: normal; }
.lines {
  width: 100%;
  border-collapse: collapse;
  margin: 0 0 8mm;
  font-size: 12.5px;
}
.lines thead th {
  padding: 8px 6px 10px;
  border-bottom: 1.5px solid var(--deep);
  color: var(--deep);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-align: start;
  background: var(--card);
}
.lines td {
  padding: 11px 6px;
  border-bottom: 1px solid var(--border);
  vertical-align: top;
}
.col-idx { width: 28px; color: var(--muted); font-weight: 300; }
.col-item { text-align: start; word-break: break-word; }
.item-name { font-weight: 500; color: var(--deep); }
.item-sub {
  display: block;
  margin-top: 2px;
  font-size: 11px;
  font-weight: 300;
  color: var(--muted);
}
.col-qty { width: 52px; text-align: center; }
.col-unit, .col-total { width: 92px; text-align: end; white-space: nowrap; }
.money {
  font-variant-numeric: tabular-nums;
  font-weight: 500;
  white-space: nowrap;
}
.money .cur {
  font-weight: 400;
  opacity: 0.88;
}
.close {
  break-inside: avoid;
  page-break-inside: avoid;
}
.totals-wrap {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 8mm;
}
.totals {
  border-collapse: collapse;
  min-width: 248px;
}
.totals th, .totals td {
  padding: 6px 0;
  font-size: 13px;
}
.totals th {
  font-weight: 400;
  color: var(--muted);
  text-align: start;
  padding-inline-end: 28px;
}
.totals td { text-align: end; font-weight: 500; }
.totals tr.is-total th,
.totals tr.is-total td {
  padding-top: 10px;
  border-top: 1px solid var(--border);
  color: var(--deep);
  font-weight: 600;
  font-size: 14px;
}
.totals tr.is-discount td { color: var(--burgundy); }
.pay {
  padding: 12px 14px;
  background: var(--strip);
  margin-bottom: 8mm;
  font-size: 13px;
}
.pay-row { display: flex; justify-content: space-between; gap: 16px; padding: 2px 0; }
.pay-row .k { color: var(--muted); }
.pay-row .v { font-weight: 500; color: var(--deep); }
.foot {
  border-top: 1px solid var(--border);
  padding-top: 12px;
  font-size: 12px;
  font-weight: 300;
  color: var(--muted);
  text-align: center;
}
.foot a { color: var(--burgundy); text-decoration: none; font-weight: 400; }
@page {
  size: A4;
  margin: 14mm 0 16mm;
}
@page :first {
  margin-top: 0;
}
@media print {
  body { background: #fff; }
  .no-print { display: none !important; }
  .sheet {
    width: auto;
    min-height: 0;
    margin: 0;
    box-shadow: none;
  }
  .mast {
    margin: 0;
    padding-top: 16mm;
  }
  .content { padding-bottom: 0; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  .close { break-inside: avoid; page-break-inside: avoid; }
}
@media (max-width: 720px) {
  .sheet { width: auto; min-height: 0; margin: 0; box-shadow: none; }
  .mast, .content { padding-left: 16px; padding-right: 16px; }
  .meta, .parties, .brand, .doc-head { display: block; }
  .seller, .doc-head { text-align: start; margin-top: 16px; }
  .logo { width: 128px; }
}
`.trim()
}
