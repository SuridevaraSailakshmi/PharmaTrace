import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LabelRenderer } from '@/components/qr/LabelRenderer';

describe('LabelRenderer', () => {
  const sampleData = {
    product_name: 'EMPAGLIFLOZIN MICRONIZED IH',
    batch_no: 'PGB 00325AL',
    license_no: '49/HD/AP/2004/B/R',
    cas_no: '915095-99-7',
    mfg_date: '2026-04-01',
    retest_expiry_date: '2029-04-20',
    container_no: '01/02',
    country_of_origin: 'India',
    storage: 'Store at Ambient Condition',
    manufactured_by: 'ALMELO PRIVATE LIMITED, UNIT-I',
    manufacturer_address: 'Plot No. A-38 & 39, Road No. 7, IDA Nacharam, Hyderabad',
    wh_format: 'WH/SOP/011/F-03/07-01-01-2025',
    gross_weight: '28.44',
    tare_weight: '3.44',
    net_weight: '25.00',
    sscc: '006141410000000018',
  };

  it('renders all required product, weight, manufacturer, QR, PRC, and WH format sections', () => {
    const html = renderToStaticMarkup(
      React.createElement(LabelRenderer, {
        prc: 'PRC-2026-000001',
        qrSvg: '<svg data-qr="true"></svg>',
        payloadData: sampleData,
        weightUnit: 'Kgs',
      })
    );

    expect(html).toContain('EMPAGLIFLOZIN MICRONIZED IH');
    expect(html).toContain('PGB 00325AL');
    expect(html).toContain('49/HD/AP/2004/B/R');
    expect(html).toContain('915095-99-7');
    expect(html).toContain('01/04/2026');
    expect(html).toContain('20/04/2029');
    expect(html).not.toContain('2026-04-01');
    expect(html).not.toContain('2029-04-20');
    expect(html).toContain('01/02');
    expect(html).toContain('India');
    expect(html).toContain('Store at Ambient Condition');
    expect(html).toContain('ALMELO PRIVATE LIMITED, UNIT-I');
    expect(html).toContain('Plot No. A-38 &amp; 39, Road No. 7, IDA Nacharam, Hyderabad');
    expect(html).toContain('28.44 Kgs');
    expect(html).toContain('3.44 Kgs');
    expect(html).toContain('25.00 Kgs');
    expect(html).toContain('WH/SOP/011/F-03/07-01-01-2025');
    expect(html).toContain('data-qr="true"');

    // PRC and SSCC must NOT appear in visible physical label text
    expect(html).not.toContain('PRC-2026-000001');
    expect(html).not.toContain('006141410000000018');
    // WhatsApp caption must NOT appear
    expect(html).not.toContain('Our output was');
  });

  it('unwraps nested QRPayload objects cleanly for history/verification compatibility', () => {
    const html = renderToStaticMarkup(
      React.createElement(LabelRenderer, {
        prc: 'PRC-2026-000002',
        qrSvg: '<svg/>',
        payloadData: {
          v: 1,
          prc: 'PRC-2026-000002',
          sscc: '006141410000000025',
          data: sampleData,
        } as unknown as Record<string, string | number>,
      })
    );

    expect(html).toContain('EMPAGLIFLOZIN MICRONIZED IH');
    expect(html).not.toContain('PRC-2026-000002');
    expect(html).not.toContain('006141410000000025');
  });

  it('renders legacy historical records without wh_format and formats bare weight numbers with Kgs', () => {
    const html = renderToStaticMarkup(
      React.createElement(LabelRenderer, {
        prc: 'PRC-2026-000001',
        qrSvg: '<svg/>',
        payloadData: {
          product_name: 'Paracetamol API',
          batch_no: 'PCM-DEMO-001',
          license_no: 'LIC-API-DEMO-001',
          cas_no: '103-90-2',
          mfg_date: '2026-09-15',
          retest_expiry_date: '2028-09-14',
          container_no: 'CONT-DEMO-001',
          country_of_origin: 'India',
          storage: 'Store in a cool, dry place below 25°C',
          manufactured_by: 'Demo Pharmaceutical Manufacturing Unit',
          manufacturer_address: 'Hyderabad, Telangana, India',
          gross_weight: '26.50',
          tare_weight: '1.50',
          net_weight: '25.00',
        },
      })
    );

    expect(html).toContain('Paracetamol API');
    expect(html).toContain('26.50 Kgs');
    expect(html).toContain('1.50 Kgs');
    expect(html).toContain('25.00 Kgs');
    expect(html).not.toContain('PRC-2026-000001');
  });

  it('orders all nine product fields before Manufactured By and preserves exact PREGABALIN USP reference structure', () => {
    const html = renderToStaticMarkup(
      React.createElement(LabelRenderer, {
        prc: 'PRC-2026-000099',
        qrSvg: '<svg viewBox="0 0 29 29" data-qr="square"></svg>',
        payloadData: {
          product_name: 'PREGABALIN USP',
          batch_no: 'PGB 00325AL',
          license_no: '49/HD/AP/2004/B/R',
          cas_no: '148553-50-8',
          mfg_date: '15/06/2026',
          retest_expiry_date: '14/06/2031',
          container_no: '01/02',
          country_of_origin: 'India',
          storage: '"Store at Ambient Condition"',
          manufactured_by: 'ALMELO PRIVATE LIMITED, UNIT - I',
          manufacturer_address: 'Plot No. A-38 & 39, Road No. 7, IDA Kukatpally,\nHyderabad-500037, Telangana State, India',
          wh_format: 'WH/SOP/011/F-03/07-01-01-2025',
          gross_weight: '28.44',
          tare_weight: '3.44',
          net_weight: '25.00',
        },
        weightUnit: 'Kgs',
      })
    );

    const expectedOrder = [
      'Product Name',
      'Batch No.',
      'License No.',
      'CAS No.',
      'Mfg. Date',
      'Re-test/Expiry Date',
      'Container No.',
      'Country of Origin',
      'Storage',
      'Manufactured By',
      'Plot No. A-38 &amp; 39',
    ];

    let lastIdx = -1;
    for (const marker of expectedOrder) {
      const idx = html.indexOf(marker);
      expect(idx).toBeGreaterThan(lastIdx);
      lastIdx = idx;
    }

    expect(html).toContain('Gross Weight');
    expect(html).toContain('Tare Weight');
    expect(html).toContain('Net Weight');
    expect(html).toContain('209px');
    expect(html).toContain('WH/SOP/011/F-03/07-01-01-2025');
    expect(html).not.toContain('PRC-2026-000099');
    expect(html).not.toContain('Our output was');
  });

  it('formats ISO dates as DD/MM/YYYY without timezone shift and breaks Kukatpally/Hyderabad address cleanly onto 2 lines', () => {
    const html = renderToStaticMarkup(
      React.createElement(LabelRenderer, {
        prc: 'PRC-2026-000016',
        qrSvg: '<svg viewBox="0 0 29 29" data-qr="square"></svg>',
        payloadData: {
          product_name: 'PREGABALIN USP',
          batch_no: 'PGB 00325AL',
          license_no: '49/HD/AP/2004/B/R',
          cas_no: '148553-50-8',
          mfg_date: '2026-12-23',
          retest_expiry_date: '2026-12-31',
          container_no: '01/02',
          country_of_origin: 'India',
          storage: '"Store at Ambient Condition"',
          manufactured_by: 'ALMELO PRIVATE LIMITED, UNIT - I',
          manufacturer_address:
            'Plot No. A-38 & 39, Road No. 7, IDA Kukatpally, Hyderabad-500037, Telangana State, India',
          wh_format: 'WH/SOP/011/F-03/07-01-01-2025',
          gross_weight: '28.44',
          tare_weight: '3.44',
          net_weight: '25.00',
        },
      })
    );

    expect(html).toContain('23/12/2026');
    expect(html).toContain('31/12/2026');
    expect(html).not.toContain('2026-12-23');
    expect(html).not.toContain('2026-12-31');
    expect(html).toContain('>Plot No. A-38 &amp; 39, Road No. 7, IDA Kukatpally,</div>');
    expect(html).toContain('>Hyderabad-500037, Telangana State, India</div>');
  });
});
