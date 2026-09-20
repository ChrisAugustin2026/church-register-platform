export type FieldGroup = {
  group: string;
  fields: Array<{
    label: string;
    aiReading: string;
    aiUncertainty: "High" | "Medium" | "Low" | "Not provided";
  }>;
};

export const pageSummary = {
  project: "Zion Church Register Digitisation",
  pageLabel: "Volume 1905, Page 12",
  fileName: "IMG20260714182628.jpg",
  recordCount: 5,
  reviewerName: "Mary R."
};

export const sampleFields: FieldGroup[] = [
  {
    group: "Date",
    fields: [
      { label: "Marriage Year", aiReading: "1905", aiUncertainty: "High" },
      { label: "Marriage Month", aiReading: "Jan", aiUncertainty: "High" },
      { label: "Marriage Day", aiReading: "13", aiUncertainty: "High" }
    ]
  },
  {
    group: "Party 1",
    fields: [
      { label: "Party 1 Given Name", aiReading: "Benjamin", aiUncertainty: "Medium" },
      { label: "Party 1 Surname", aiReading: "Israel", aiUncertainty: "Medium" },
      { label: "Party 1 Age", aiReading: "31", aiUncertainty: "High" },
      { label: "Party 1 Marital Condition", aiReading: "Bachelor", aiUncertainty: "High" },
      { label: "Party 1 Residence", aiReading: "Rajapettah", aiUncertainty: "Low" },
      { label: "Party 1 Father Given Name", aiReading: "", aiUncertainty: "Not provided" },
      { label: "Party 1 Father Surname", aiReading: "Israel", aiUncertainty: "Medium" }
    ]
  },
  {
    group: "Party 2",
    fields: [
      { label: "Party 2 Given Name", aiReading: "Rosma", aiUncertainty: "Low" },
      { label: "Party 2 Surname", aiReading: "Samuel", aiUncertainty: "Medium" },
      { label: "Party 2 Age", aiReading: "16", aiUncertainty: "High" },
      { label: "Party 2 Marital Condition", aiReading: "Spinster", aiUncertainty: "High" },
      { label: "Party 2 Father Given Name", aiReading: "Solomon", aiUncertainty: "Medium" },
      { label: "Party 2 Father Surname", aiReading: "", aiUncertainty: "Not provided" }
    ]
  },
  {
    group: "Ceremony And Witnesses",
    fields: [
      { label: "Marriage by Banns or Licence", aiReading: "Banns", aiUncertainty: "High" },
      { label: "Witness 1", aiReading: "A. Samuel", aiUncertainty: "Low" },
      { label: "Witness 2", aiReading: "J. Michael", aiUncertainty: "Low" },
      { label: "Officiant", aiReading: "W. B. Clarke", aiUncertainty: "Medium" }
    ]
  }
];

export const previewRecords = [1, 2, 3, 4, 5].map((recordNumber) => ({
  recordNumber,
  headerSrc: "/assets/sample-header-preview.jpg",
  recordSrc: `/assets/sample-record-${recordNumber}-preview.jpg`
}));
