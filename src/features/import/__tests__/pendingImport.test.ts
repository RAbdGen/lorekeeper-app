import { setPendingImport, takePendingImport } from '../pendingImport';

describe('pending import', () => {
  it('hands the file over once, URI untouched (percent-encoding included)', () => {
    expect(takePendingImport()).toBeNull();
    const file = { uri: 'file:///cache/DocumentPicker/Perso%20(1).pdf', name: 'Perso (1).pdf', size: 1234 };
    setPendingImport(file);
    expect(takePendingImport()).toEqual(file);
    expect(takePendingImport()).toBeNull();
  });

  it('keeps only the last file set', () => {
    setPendingImport({ uri: 'file:///a.pdf', name: 'a.pdf', size: null });
    setPendingImport({ uri: 'file:///b.pdf', name: 'b.pdf', size: null });
    expect(takePendingImport()?.uri).toBe('file:///b.pdf');
  });
});
