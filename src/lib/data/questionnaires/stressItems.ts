import { stressScales, type StressScaleId } from './stress.js';

export type LicensedStressForm = {
	permissionReference: string;
	instruction: string;
	items: readonly { sourceNumber: number; text: string }[];
};

// Populate only with the exact Russian form supplied by the rights holder or
// with documented permission for public online administration on this site.
const licensedStressForms: Partial<Record<StressScaleId, LicensedStressForm>> = {};

export function validateLicensedStressForm(
	id: StressScaleId,
	form: LicensedStressForm | undefined
): LicensedStressForm | undefined {
	if (!form?.permissionReference.trim() || !form.instruction.trim()) return undefined;
	const numbers = stressScales[id].numbers;
	if (form.items.length !== numbers.length) return undefined;
	if (form.items.some((item, index) => item.sourceNumber !== numbers[index] || !item.text.trim()))
		return undefined;
	if (new Set(form.items.map((item) => item.text.trim())).size !== numbers.length) return undefined;
	return form;
}

export function getLicensedStressForm(id: StressScaleId) {
	return validateLicensedStressForm(id, licensedStressForms[id]);
}
