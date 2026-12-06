import { forwardRef } from 'react';
import { formatWeightWithUnit } from '@/lib/validation/weight';

export interface LabelRendererProps {
  prc?: string;
  qrSvg: string;
  payloadData: Record<string, string | number | boolean | null | undefined>;
  weightUnit?: string;
}

function unwrapPayloadData(
  raw: Record<string, string | number | boolean | null | undefined>
): Record<string, string | number | boolean | null | undefined> {
  if (
    raw &&
    typeof raw === 'object' &&
    'data' in raw &&
    raw.data &&
    typeof raw.data === 'object' &&
    !Array.isArray(raw.data)
  ) {
    return raw.data as unknown as Record<string, string | number | boolean | null | undefined>;
  }
  return raw || {};
}

function displayText(val: string | number | boolean | null | undefined): string {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

function formatDisplayDate(val: string): string {
  const trimmed = val.trim();
  if (!trimmed) return '';
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const dmyDash = trimmed.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (dmyDash) {
    return `${dmyDash[1]}/${dmyDash[2]}/${dmyDash[3]}`;
  }
  return trimmed;
}

function formatManufacturerAddressLines(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const normalized = trimmed.includes('\n')
    ? trimmed
    : trimmed.replace(/,\s*(Hyderabad-\d{5,6}\b)/i, ',\n$1');
  return normalized
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export const LABEL_WIDTH_PX = 800;

export const LabelRenderer = forwardRef<HTMLDivElement, LabelRendererProps>(
  ({ qrSvg, payloadData, weightUnit }, ref) => {
    const data = unwrapPayloadData(payloadData);
    const resolvedUnit = displayText(data.weight_unit) || weightUnit || 'Kgs';

    const productName = displayText(data.product_name);
    const batchNo = displayText(data.batch_no);
    const licenseNo = displayText(data.license_no);
    const casNo = displayText(data.cas_no);
    const mfgDate = formatDisplayDate(displayText(data.mfg_date));
    const expiryDate = formatDisplayDate(displayText(data.retest_expiry_date ?? data.expiry_date));
    const containerNo = displayText(data.container_no);
    const countryOfOrigin = displayText(data.country_of_origin);
    const storage = displayText(data.storage ?? data.storage_conditions);
    const manufacturedBy = displayText(data.manufactured_by);
    const addressLines = formatManufacturerAddressLines(displayText(data.manufacturer_address));
    const whFormat = displayText(data.wh_format ?? data.document_ref);

    const grossWeight = formatWeightWithUnit(
      data.gross_weight as string | number | undefined,
      resolvedUnit
    );
    const tareWeight = formatWeightWithUnit(
      data.tare_weight as string | number | undefined,
      resolvedUnit
    );
    const netWeight = formatWeightWithUnit(
      data.net_weight as string | number | undefined,
      resolvedUnit
    );

    const productRows: Array<{ label: string; value: string }> = [
      { label: 'Product Name', value: productName },
      { label: 'Batch No.', value: batchNo },
      { label: 'License No.', value: licenseNo },
      { label: 'CAS No.', value: casNo },
      { label: 'Mfg. Date', value: mfgDate },
      { label: 'Re-test/Expiry Date', value: expiryDate },
      { label: 'Container No.', value: containerNo },
      { label: 'Country of Origin', value: countryOfOrigin },
      { label: 'Storage', value: storage },
    ];

    return (
      <div
        ref={ref}
        data-testid="pharma-label"
        className="pharmatrace-label-root bg-white text-black relative select-text"
        style={{
          boxSizing: 'border-box',
          width: `${LABEL_WIDTH_PX}px`,
          minWidth: `${LABEL_WIDTH_PX}px`,
          maxWidth: `${LABEL_WIDTH_PX}px`,
          minHeight: '437px',
          padding: '8px 6px 6px 9px',
          margin: '0 auto',
          backgroundColor: '#FFFFFF',
          color: '#000000',
          fontFamily: 'Arial, Helvetica, "Liberation Sans", sans-serif',
          WebkitFontSmoothing: 'antialiased',
        }}
      >
        {/* Single crisp ~3.5px solid black rectangular frame inside outer white sheet margin */}
        <div
          data-testid="pharma-label-frame"
          style={{
            boxSizing: 'border-box',
            border: '3.5px solid #000000',
            borderRadius: '0px',
            width: '100%',
            minHeight: '423px',
            padding: '13px 31px 9px 12px',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            backgroundColor: '#FFFFFF',
          }}
        >
          {/* Left Section — Product Fields, Manufacturer, Address & Bottom-Left WH/SOP */}
          <div
            style={{
              width: '518px',
              display: 'flex',
              flexDirection: 'column',
              boxSizing: 'border-box',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {productRows.map((row) => (
                <div
                  key={row.label}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '175px 10px 1fr',
                    alignItems: 'baseline',
                    fontSize: '16.5px',
                    lineHeight: '23px',
                    color: '#000000',
                  }}
                >
                  <span style={{ fontWeight: 700 }}>{row.label}</span>
                  <span style={{ fontWeight: 400, textAlign: 'center' }}>:</span>
                  <span style={{ fontWeight: 400, paddingLeft: '2px', wordBreak: 'break-word' }}>
                    {row.value || '—'}
                  </span>
                </div>
              ))}

              {/* Row 10: Manufactured By */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '175px 10px 1fr',
                  alignItems: 'baseline',
                  fontSize: '16.5px',
                  lineHeight: '23px',
                  color: '#000000',
                }}
              >
                <span style={{ fontWeight: 700 }}>Manufactured By</span>
                <span style={{ fontWeight: 700, textAlign: 'center' }}>:</span>
                <span
                  style={{
                    fontWeight: 700,
                    paddingLeft: '2px',
                    textTransform: 'uppercase',
                    letterSpacing: '-0.015em',
                    wordBreak: 'break-word',
                  }}
                >
                  {manufacturedBy || '—'}
                </span>
              </div>
            </div>

            {/* Manufacturer Address directly underneath Manufactured By (~31px vertical pitch) */}
            {addressLines.length > 0 && (
              <div
                data-testid="label-manufacturer-address"
                style={{
                  marginTop: '8px',
                  fontSize: '16.5px',
                  lineHeight: '31px',
                  fontWeight: 400,
                  color: '#000000',
                }}
              >
                {addressLines.map((line, idx) => (
                  <div key={idx} style={{ wordBreak: 'break-word' }}>
                    {line}
                  </div>
                ))}
              </div>
            )}

            {/* Footer WH/SOP Reference bottom-left (~31px pitch from last address line) */}
            {whFormat && (
              <div
                style={{
                  marginTop: '4px',
                  fontSize: '16.5px',
                  lineHeight: '23px',
                  fontWeight: 700,
                  color: '#000000',
                }}
              >
                {whFormat}
              </div>
            )}
          </div>

          {/* Right Section — Upper-Right Weights (aligned at Batch No. row) & Lower-Right Square QR */}
          <div
            style={{
              width: '210px',
              paddingTop: '31px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-start',
              boxSizing: 'border-box',
              flexShrink: 0,
            }}
          >
            {/* Compact Aligned Weights without border box */}
            <div
              style={{
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                fontSize: '16.5px',
                lineHeight: '23px',
                color: '#000000',
              }}
            >
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '115px 10px 1fr',
                  alignItems: 'baseline',
                }}
              >
                <span style={{ fontWeight: 700 }}>Gross Weight</span>
                <span style={{ fontWeight: 400, textAlign: 'center' }}>:</span>
                <span style={{ fontWeight: 400, paddingLeft: '2px', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                  {grossWeight || '—'}
                </span>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '115px 10px 1fr',
                  alignItems: 'baseline',
                }}
              >
                <span style={{ fontWeight: 700 }}>Tare Weight</span>
                <span style={{ fontWeight: 400, textAlign: 'center' }}>:</span>
                <span style={{ fontWeight: 400, paddingLeft: '2px', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                  {tareWeight || '—'}
                </span>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '115px 10px 1fr',
                  alignItems: 'baseline',
                }}
              >
                <span style={{ fontWeight: 700 }}>Net Weight</span>
                <span style={{ fontWeight: 400, textAlign: 'center' }}>:</span>
                <span
                  style={{
                    fontWeight: 700,
                    paddingLeft: '2px',
                    fontVariantNumeric: 'tabular-nums',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {netWeight || '—'}
                </span>
              </div>
            </div>

            {/* Lower-Right Square QR Code (203px rendered QR modules inside 209px quiet frame) */}
            <div
              style={{
                marginTop: '40px',
                width: '209px',
                height: '209px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {qrSvg ? (
                <div
                  data-testid="label-qr-svg"
                  className="[&_svg]:w-full [&_svg]:h-full [&_svg]:block [&_svg]:max-w-full [&_svg]:max-h-full"
                  style={{
                    width: '209px',
                    height: '209px',
                    minWidth: '209px',
                    minHeight: '209px',
                    padding: '3px',
                    backgroundColor: '#FFFFFF',
                    boxSizing: 'border-box',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'visible',
                    flexShrink: 0,
                  }}
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
              ) : (
                <div
                  style={{
                    width: '209px',
                    height: '209px',
                    padding: '12px',
                    border: '1px dashed #999999',
                    backgroundColor: '#FFFFFF',
                    boxSizing: 'border-box',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    flexShrink: 0,
                  }}
                >
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      color: '#333333',
                    }}
                  >
                    Verified Record
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }
);
LabelRenderer.displayName = 'LabelRenderer';
