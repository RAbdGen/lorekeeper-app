import type { PinnedFile } from '../sources.ts';

/**
 * Pinned inputs of the origins build (`npm run srd:origins`). The SRD 5.2.1
 * PDFs are the ones of the spell build (`../sources.ts`); the SRD 5.1 PDFs
 * are added here, in their own module, so that the two builds stay
 * independent. Changing a hash is a deliberate act: rerun the build and review
 * the report.
 */
export { EN_PDF as EN_PDF_52, FR_PDF as FR_PDF_52 } from '../sources.ts';

export const EN_PDF_51: PinnedFile = {
  name: 'SRD_CC_v5.1.pdf',
  url: 'https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1.pdf',
  sha256: '2504d2a0abb0a4d491a939be4f17910a2dde0312570ab8d208080225ccf0a1f0',
};

export const FR_PDF_51: PinnedFile = {
  name: 'SRD_CC_v5.1_FR.pdf',
  url: 'https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1_FR.pdf',
  sha256: 'f5cdd4d34c8e61f9c2db5cbaeaf7c75f245a3de001136b7e9037a653c7aa1ccc',
};
