const fieldKeyByLabel: Record<string, string> = {
  "Marriage Year": "marriage_year",
  "Marriage Month": "marriage_month",
  "Marriage Day": "marriage_day",
  "Party 1 Given Name": "party1_given_name",
  "Party 1 Surname": "party1_surname",
  "Party 1 Age": "party1_age",
  "Party 1 Marital Condition": "party1_marital_condition",
  "Party 1 Rank or Profession": "party1_rank_or_profession",
  "Party 1 Residence": "party1_residence",
  "Party 1 Father Given Name": "party1_father_given_name",
  "Party 1 Father Surname": "party1_father_surname",
  "Party 2 Given Name": "party2_given_name",
  "Party 2 Surname": "party2_surname",
  "Party 2 Age": "party2_age",
  "Party 2 Marital Condition": "party2_marital_condition",
  "Party 2 Rank or Profession": "party2_rank_or_profession",
  "Party 2 Residence": "party2_residence",
  "Party 2 Father Given Name": "party2_father_given_name",
  "Party 2 Father Surname": "party2_father_surname",
  "Marriage by Banns or Licence": "banns_or_licence",
  "Signatures of the Parties": "party_signatures",
  "Witness 1": "witness_1",
  "Witness 2": "witness_2",
  "Officiant": "officiant",
  "Notes": "notes"
};

export function fieldKeyForLabel(fieldLabel: string) {
  return fieldKeyByLabel[fieldLabel] || fieldLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}
