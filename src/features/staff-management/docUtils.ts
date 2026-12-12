export const MAX_DOC_BYTES = 800 * 1024;

// Read a chosen file as a data URL so it can be viewed later
export function readDoc(file: File): Promise<{ dataUrl: string; error: string }> {
  return new Promise(resolve => {
    if (file.size > MAX_DOC_BYTES) {
      resolve({ dataUrl: '', error: 'File is larger than 800 KB. Choose a smaller file or photo.' });
      return;
    }
    const r = new FileReader();
    r.onload = () => resolve({ dataUrl: String(r.result), error: '' });
    r.onerror = () => resolve({ dataUrl: '', error: 'Could not read the file.' });
    r.readAsDataURL(file);
  });
}

export function downloadCsv(name: string, head: string[], rows: (string | number)[][]): void {
  const lines = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
  const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}