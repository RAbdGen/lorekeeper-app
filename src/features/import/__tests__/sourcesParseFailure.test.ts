import { buildSheetPages, scalePages, sheetAsSyntheticPages } from '../../../test-utils/aideddSheetFixture';
import { buildSyntheticPdf } from '../../../test-utils/syntheticPdf';
import { parseAideddSheet2014 } from '../aideddSheet2014';
import { aideddSheet2014PdfSource } from '../sources';
import { ImportError } from '../types';

jest.mock('../aideddSheet2014', () => ({
  ...jest.requireActual('../aideddSheet2014'),
  parseAideddSheet2014: jest.fn(),
}));

const parseMock = parseAideddSheet2014 as jest.MockedFunction<typeof parseAideddSheet2014>;
const pdf = () => buildSyntheticPdf(sheetAsSyntheticPages(buildSheetPages()));

describe('aideddSheet2014PdfSource errors', () => {
  let errorSpy: jest.SpyInstance;
  beforeEach(() => {
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => errorSpy.mockRestore());

  it('turns an unexpected failure of the parser into parseFailed, logged', async () => {
    parseMock.mockImplementationOnce(() => {
      throw new RangeError('boom');
    });
    const error = await aideddSheet2014PdfSource.parse(pdf()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ImportError);
    expect(error).toMatchObject({ code: 'parseFailed' });
    expect((error as ImportError).message).toContain('boom');
    expect(errorSpy).toHaveBeenCalled();
  });

  it('lets an ImportError of the parser through unchanged', async () => {
    parseMock.mockImplementationOnce(() => {
      throw new ImportError('notASheet', 'x');
    });
    await expect(aideddSheet2014PdfSource.parse(pdf())).rejects.toMatchObject({ code: 'notASheet' });
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('reports a sheet printed at a scale out of range as badScale, not as an unexpected failure', async () => {
    const actual = jest.requireActual('../aideddSheet2014') as typeof import('../aideddSheet2014');
    parseMock.mockImplementationOnce(actual.parseAideddSheet2014);
    const scaled = buildSyntheticPdf(sheetAsSyntheticPages(scalePages(buildSheetPages(), 0.5)));
    await expect(aideddSheet2014PdfSource.parse(scaled)).rejects.toMatchObject({ code: 'badScale' });
    expect(errorSpy).not.toHaveBeenCalled();
  });
});
