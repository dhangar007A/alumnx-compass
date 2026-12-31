export const fees = { standard: 20060, placement: 25000, mentoring: 125000 };
const rupees = (amount: number) => "₹" + amount.toLocaleString("en-IN");
export const standard = rupees(fees.standard);
export const placement = rupees(fees.placement);
export const mentoring = rupees(fees.mentoring);
export const difference = rupees(fees.placement - fees.standard);
export const acceleratorFees = `The Accelerator’s Standard plan is ${standard}. Placement Support is ${placement}. Both include GST. Placement Support costs ${difference} more.`;
export const mentoringFee = `Personalised AI Mentorship costs ${mentoring} per participant.`;
export const certificate =
  "Both Accelerator plans include Saturday sessions and an AI agent project with a certificate.";
export const guarantee =
  "Alumnx offers placement assistance, but it does not guarantee employment.";
export const benefits =
  "Both plans include daily interview preparation and a personal referral for the top 10 graduates. Only Placement Support includes placement training, mock interviews and placement support for deserving candidates.";
export const comparison = `Standard costs ${standard} and includes daily interview preparation, but no mock interviews.\n\nPlacement Support costs ${placement} and adds placement training, mock interviews and support for deserving candidates. Both prices include GST. The difference is ${difference}.`;

export function suggestPlan(budget: number | undefined, mocks: boolean) {
  if (budget != null && budget < fees.standard)
    return "Neither plan fits this budget.";
  if (mocks && budget != null && budget < fees.placement)
    return "Standard fits your budget but excludes mock interviews. Neither plan meets both needs.";
  return mocks
    ? "Placement Support includes mock interviews and placement training."
    : "Standard keeps the fee lower and includes daily interview preparation.";
}
