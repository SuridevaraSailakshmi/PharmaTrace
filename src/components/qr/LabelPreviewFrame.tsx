'use client';

import React, { useEffect, useRef, useState } from 'react';
import { LabelRenderer, LABEL_WIDTH_PX } from '@/components/qr/LabelRenderer';

export interface LabelPreviewFrameProps {
  prc: string;
  qrSvg: string;
  payloadData: Record<string, string | number | boolean | null | undefined>;
  weightUnit?: string;
  labelRef?: React.RefObject<HTMLDivElement | null>;
  onScaleChange?: (scale: number) => void;
}

export function LabelPreviewFrame({
  prc,
  qrSvg,
  payloadData,
  weightUnit,
  labelRef,
  onScaleChange,
}: LabelPreviewFrameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const internalLabelRef = useRef<HTMLDivElement | null>(null);
  const resolvedLabelRef = labelRef ?? internalLabelRef;
  const [scale, setScale] = useState(1);
  const [scaledHeight, setScaledHeight] = useState<string>('auto');

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateScale = (containerWidth: number) => {
      const padding = window.innerWidth >= 640 ? 48 : 24;
      const availableWidth = containerWidth - padding;
      if (availableWidth > 0 && availableWidth < LABEL_WIDTH_PX) {
        const nextScale = availableWidth / LABEL_WIDTH_PX;
        setScale(nextScale);
        onScaleChange?.(nextScale);
        const labelHeight = resolvedLabelRef.current?.offsetHeight ?? 440;
        const paddingY = window.innerWidth >= 640 ? 48 : 24;
        setScaledHeight(`${Math.ceil(labelHeight * nextScale + paddingY)}px`);
      } else {
        setScale(1);
        setScaledHeight('auto');
        onScaleChange?.(1);
      }
    };

    updateScale(container.getBoundingClientRect().width);

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        updateScale(entry.contentRect.width);
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [prc, qrSvg, payloadData, weightUnit, resolvedLabelRef, onScaleChange]);

  return (
    <div
      ref={containerRef}
      className="bg-[var(--color-bg-secondary)] p-0 rounded-xl shadow-inner border border-[var(--color-border)] print-mode overflow-hidden max-w-full flex justify-center"
    >
      <div
        data-label-scale-wrapper
        className="w-full p-3 sm:p-6 flex justify-center"
        style={{ height: scale < 1 ? scaledHeight : 'auto' }}
      >
        <div
          data-label-scaled-stage
          className="origin-top"
          style={{
            transform: `scale(${scale})`,
            width: `${LABEL_WIDTH_PX}px`,
          }}
        >
          <LabelRenderer
            ref={resolvedLabelRef}
            qrSvg={qrSvg}
            prc={prc}
            payloadData={payloadData}
            weightUnit={weightUnit}
          />
        </div>
      </div>
    </div>
  );
}
