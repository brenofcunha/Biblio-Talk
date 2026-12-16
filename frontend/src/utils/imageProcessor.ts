const ACCEPTED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_INPUT_BYTES = 5 * 1024 * 1024; // 5 MB

export interface ProcessedImageResult {
  file: File;
  previewUrl: string;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível decodificar a imagem selecionada.'));
    };
    img.src = objectUrl;
  });
}

function validateInputFile(file: File): void {
  if (!ACCEPTED_MIME_TYPES.has(file.type)) {
    throw new Error('Formato não suportado. Use uma imagem JPEG, PNG ou WebP.');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('A imagem excede o limite de 5 MB.');
  }
}

async function cropAndConvertToWebP(
  file: File,
  targetWidth: number,
  targetHeight: number,
  outputFileName: string,
  quality = 0.85,
): Promise<ProcessedImageResult> {
  validateInputFile(file);
  const img = await loadImageElement(file);

  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  const targetRatio = targetWidth / targetHeight;
  const srcRatio = srcWidth / srcHeight;

  let cropWidth = srcWidth;
  let cropHeight = srcHeight;
  let offsetX = 0;
  let offsetY = 0;

  if (srcRatio > targetRatio) {
    cropWidth = Math.round(srcHeight * targetRatio);
    offsetX = Math.round((srcWidth - cropWidth) / 2);
  } else {
    cropHeight = Math.round(srcWidth / targetRatio);
    offsetY = Math.round((srcHeight - cropHeight) / 2);
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas indisponível neste navegador.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, offsetX, offsetY, cropWidth, cropHeight, 0, 0, targetWidth, targetHeight);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error('Falha ao converter imagem para WebP.'));
      },
      'image/webp',
      quality,
    );
  });

  const processedFile = new File([blob], outputFileName, { type: 'image/webp' });
  const previewUrl = URL.createObjectURL(blob);
  return { file: processedFile, previewUrl };
}

/** Center-crops 1:1, resizes to 400x400 px, and converts to WebP (q=0.85). */
export function processAvatarImage(file: File): Promise<ProcessedImageResult> {
  return cropAndConvertToWebP(file, 400, 400, 'avatar.webp', 0.85);
}

/** Center-crops 3:1, resizes to 1200x400 px, and converts to WebP (q=0.85). */
export function processBannerImage(file: File): Promise<ProcessedImageResult> {
  return cropAndConvertToWebP(file, 1200, 400, 'banner.webp', 0.85);
}

/** Center-crops 2:3, resizes to 400x600 px, and converts to WebP (q=0.85). */
export function processBookCoverImage(file: File): Promise<ProcessedImageResult> {
  return cropAndConvertToWebP(file, 400, 600, 'cover.webp', 0.85);
}
