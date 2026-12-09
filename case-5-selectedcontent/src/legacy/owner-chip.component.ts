// Legacy chip from before the migration. Static template with one native element; the browser,
// not application code, writes into <selectedcontent>.
export const ownerChip = {
  template: '<span class="chip"><selectedcontent></selectedcontent></span>',
};
