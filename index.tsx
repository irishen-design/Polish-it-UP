/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI, Modality } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// DOM Elements
const generationForm = document.getElementById('generation-form') as HTMLFormElement;
const generateBtn = document.getElementById('generate-btn') as HTMLButtonElement;
const imageGallery = document.getElementById('image-gallery')!;
const loader = document.getElementById('loader')!;

// Base Image Elements
const imageUpload = document.getElementById('image-upload') as HTMLInputElement;
const imagePreviewContainer = document.getElementById('image-preview-container')!;
const imagePreview = document.getElementById('image-preview') as HTMLImageElement;
const uploadPlaceholder = document.getElementById('upload-placeholder')!;

// Extra Refs Elements
const extraRefsUpload = document.getElementById('extra-refs-upload') as HTMLInputElement;
const extraRefsPreviewContainer = document.getElementById('extra-refs-preview-container')!;
const extraRefsPlaceholder = document.getElementById('extra-refs-placeholder')!;

// Parameter Elements
const presetsSelect = document.getElementById('presets-select') as HTMLSelectElement;
const styleModeSelect = document.getElementById('style-mode-select') as HTMLSelectElement;
const lightingSelect = document.getElementById('lighting-select') as HTMLSelectElement;
const materialsInput = document.getElementById('materials-input') as HTMLInputElement;
const contextElementsInput = document.getElementById('context-elements-input') as HTMLInputElement;
const atmosphereSelect = document.getElementById('atmosphere-select') as HTMLSelectElement;
const cameraToneSelect = document.getElementById('camera-tone-select') as HTMLSelectElement;
const outputAspectSelect = document.getElementById('output-aspect-select') as HTMLSelectElement;
const notesInput = document.getElementById('notes-input') as HTMLTextAreaElement;
const scaleSanityCheckbox = document.getElementById('scale-sanity-checkbox') as HTMLInputElement;

// State
type ImageFile = { base64: string; mimeType: string; };
let uploadedImage: ImageFile | null = null;
let extraRefImages: ImageFile[] = [];

// Data
const presets: Record<string, any> = {
  'tokyo-realism': {
    styleMode: 'photoreal',
    lighting: 'overcast',
    atmosphere: 'clean',
    cameraTone: 'neutral',
    materials: 'clear low-iron glass, warm concrete',
    contextElements: 'street trees, subtle cars, pedestrians',
    outputAspect: 'match_input',
    notes: '',
  },
  'board-clay': {
    styleMode: 'clay_AO',
    lighting: 'soft_sunny',
    cameraTone: 'low_contrast_matte',
    contextElements: '',
    outputAspect: 'A3_landscape',
    materials: '',
    atmosphere: 'clean',
    notes: '',
  },
};

// Functions
function fileToBase64(file: File): Promise<ImageFile> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(',')[1];
      resolve({ base64, mimeType: file.type });
    };
    reader.onerror = (error) => reject(error);
    reader.readAsDataURL(file);
  });
}

function updateButtonState() {
  generateBtn.disabled = !uploadedImage;
}

function displayError(message: string) {
    imageGallery.innerHTML = '';
    const errorParagraph = document.createElement('p');
    errorParagraph.textContent = `Error: ${message}`;
    errorParagraph.style.color = '#ff6b6b';
    imageGallery.appendChild(errorParagraph);
}

function buildPrompt(): string {
  const promptParts: string[] = [
    "You are an architectural image finisher. Preserve all building geometry and perspective exactly as in the base image. Only modify lighting, materials, entourage, sky, landscaping, context fill, and gentle post-process polish. Keep scale realistic. Prioritize façade legibility. If a user request would distort structure, keep geometry unchanged and do the closest safe alternative.",
    "Apply the following finishing parameters:"
  ];

  const params = {
    "Style": styleModeSelect.value,
    "Lighting": lightingSelect.value,
    "Atmosphere": atmosphereSelect.value,
    "Camera Tone": cameraToneSelect.value,
    "Output Aspect Ratio": outputAspectSelect.value,
    "Materials to add/change": materialsInput.value,
    "Context elements to add": contextElementsInput.value,
    "Enforce realistic scale": scaleSanityCheckbox.checked ? 'Yes' : 'No',
    "Additional Notes": notesInput.value,
  };

  for (const [key, value] of Object.entries(params)) {
    if (value && String(value).trim() !== '') {
        promptParts.push(`- ${key}: ${value}`);
    }
  }

  return promptParts.join('\n');
}

async function generateImage(event: Event) {
  event.preventDefault();

  if (!uploadedImage) {
    alert('Please upload a base image.');
    return;
  }
  
  loader.classList.remove('hidden');
  imageGallery.innerHTML = '';
  generateBtn.disabled = true;

  try {
    const prompt = buildPrompt();
    const parts: any[] = [];
    
    // Add base image
    parts.push({
      inlineData: { data: uploadedImage.base64, mimeType: uploadedImage.mimeType },
    });

    // Add extra ref images
    extraRefImages.forEach(img => {
      parts.push({
        inlineData: { data: img.base64, mimeType: img.mimeType },
      });
    });

    // Add text prompt
    parts.push({ text: prompt });
    
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image-preview',
      contents: { parts },
      config: {
        responseModalities: [Modality.IMAGE, Modality.TEXT],
      },
    });
    
    let imageFound = false;
    for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData) {
            const src = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
            const img = new Image();
            img.src = src;
            img.alt = "Generated architectural image";
            imageGallery.appendChild(img);
            imageFound = true;
            break; // Assuming one image output
        }
    }

    if (!imageFound) {
        displayError('The model did not return an image. Try adjusting your parameters.');
    }

  } catch (error) {
    console.error("Error generating images:", error);
    displayError('Could not generate image. Check the console for details.');
  } finally {
    loader.classList.add('hidden');
    generateBtn.disabled = false;
  }
}

function applyPreset(presetName: string) {
  const preset = presets[presetName];
  if (!preset) return;

  styleModeSelect.value = preset.styleMode;
  lightingSelect.value = preset.lighting;
  atmosphereSelect.value = preset.atmosphere;
  cameraToneSelect.value = preset.cameraTone;
  materialsInput.value = preset.materials;
  contextElementsInput.value = preset.contextElements;
  outputAspectSelect.value = preset.outputAspect;
  notesInput.value = preset.notes;
}


// Event Listeners
imagePreviewContainer.addEventListener('click', () => imageUpload.click());

imageUpload.addEventListener('change', async (event) => {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  if (file) {
    try {
      uploadedImage = await fileToBase64(file);
      imagePreview.src = `data:${uploadedImage.mimeType};base64,${uploadedImage.base64}`;
      imagePreview.classList.remove('hidden');
      uploadPlaceholder.classList.add('hidden');
      updateButtonState();
    } catch (error) {
      console.error('Error reading file:', error);
      alert('Could not read the selected file.');
      uploadedImage = null;
      updateButtonState();
    }
  }
});

extraRefsPreviewContainer.addEventListener('click', () => extraRefsUpload.click());

extraRefsUpload.addEventListener('change', async (event) => {
  const target = event.target as HTMLInputElement;
  const files = target.files ? Array.from(target.files) : [];
  
  if (files.length > 0) {
    // Limit to 3 files
    const filesToProcess = files.slice(0, 3);
    
    try {
      extraRefImages = await Promise.all(filesToProcess.map(fileToBase64));
      
      // Update preview UI
      extraRefsPreviewContainer.innerHTML = ''; // Clear existing previews
      extraRefsPlaceholder.classList.add('hidden');

      extraRefImages.forEach(imgFile => {
        const img = document.createElement('img');
        img.src = `data:${imgFile.mimeType};base64,${imgFile.base64}`;
        img.alt = "Reference image preview";
        extraRefsPreviewContainer.appendChild(img);
      });

    } catch (error) {
      console.error('Error reading reference files:', error);
      alert('Could not read the selected reference files.');
      extraRefImages = [];
    }
  }
});

presetsSelect.addEventListener('change', (event) => {
  const selectedPreset = (event.target as HTMLSelectElement).value;
  if (selectedPreset) {
    applyPreset(selectedPreset);
  }
});

generationForm.addEventListener('submit', generateImage);