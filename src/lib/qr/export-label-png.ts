import * as htmlToImage from 'html-to-image';
import { LABEL_WIDTH_PX } from '@/components/qr/LabelRenderer';

/**
 * Exports the rendered physical LabelRenderer DOM element to a high-resolution PNG
 * suitable for thermal/laser physical label printing, matching the preview identically.
 */
export async function exportLabelAsPng(labelNode: HTMLElement, fileName: string): Promise<void> {
  const rectHeight = labelNode.offsetHeight || undefined;
  const dataUrl = await htmlToImage.toPng(labelNode, {
    quality: 1,
    pixelRatio: 3,
    backgroundColor: '#ffffff',
    width: LABEL_WIDTH_PX,
    height: rectHeight,
    style: {
      transform: 'scale(1)',
      margin: '0',
      boxShadow: 'none',
    },
  });

  const link = document.createElement('a');
  link.download = fileName;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
