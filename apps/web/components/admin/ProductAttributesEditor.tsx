'use client';

import type { AdminProductDetail } from '@/lib/admin/types';

type Specification = AdminProductDetail['specifications'][number];
type ProductOption = AdminProductDetail['options'][number];

const fieldClass =
  'w-full rounded-sm border border-admin-line bg-white px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none disabled:bg-admin-linen/50';
const actionClass =
  'rounded-sm border border-admin-line px-2.5 py-1.5 text-[11px] font-medium text-admin-charcoal hover:bg-admin-linen disabled:opacity-40';

export function ProductAttributesEditor({
  specifications,
  options,
  disabled,
  onSpecificationsChange,
  onOptionsChange,
  onOptionValueRename
}: {
  specifications: Specification[];
  options: ProductOption[];
  disabled?: boolean;
  onSpecificationsChange: (value: Specification[]) => void;
  onOptionsChange: (value: ProductOption[]) => void;
  onOptionValueRename?: (key: string, from: string, to: string) => void;
}) {
  const duplicateSpecLabels = new Set(
    specifications
      .map((item) => item.label.trim().toLowerCase())
      .filter((label, index, labels) => label && labels.indexOf(label) !== index)
  );
  const duplicateOptionKeys = new Set(
    options
      .map((item) => item.key.trim().toLowerCase())
      .filter((key, index, keys) => key && keys.indexOf(key) !== index)
  );

  const addSpecification = () => onSpecificationsChange([...specifications, { label: '', value: '' }]);
  const addOption = () => {
    let suffix = options.length + 1;
    let key = `option_${suffix}`;
    while (options.some((option) => option.key === key)) key = `option_${++suffix}`;
    onOptionsChange([...options, { key, label: '', display: 'pill', values: [{ value: '' }] }]);
  };

  return (
    <div className="space-y-5">
      <section className="rounded-sm border border-admin-line bg-admin-linen/30 p-4" aria-labelledby="product-specifications-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 id="product-specifications-heading" className="text-xs font-semibold text-admin-obsidian">Specifications</h3>
            <p className="mt-1 text-[11px] text-admin-muted">Add the details customers should see on the product page.</p>
          </div>
          {!disabled ? <button type="button" onClick={addSpecification} className={actionClass}>Add specification</button> : null}
        </div>
        {specifications.length ? (
          <div className="mt-3 space-y-2">
            {specifications.map((spec, index) => {
              const duplicate = duplicateSpecLabels.has(spec.label.trim().toLowerCase());
              return (
                <div key={index} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]">
                  <label className="sr-only" htmlFor={`spec-label-${index}`}>Specification name</label>
                  <input
                    id={`spec-label-${index}`}
                    value={spec.label}
                    disabled={disabled}
                    onChange={(event) => onSpecificationsChange(specifications.map((item, i) => i === index ? { ...item, label: event.target.value } : item))}
                    placeholder="Name, e.g. Material"
                    className={fieldClass}
                    aria-invalid={duplicate || !spec.label.trim()}
                  />
                  <label className="sr-only" htmlFor={`spec-value-${index}`}>Specification value</label>
                  <input
                    id={`spec-value-${index}`}
                    value={spec.value}
                    disabled={disabled}
                    onChange={(event) => onSpecificationsChange(specifications.map((item, i) => i === index ? { ...item, value: event.target.value } : item))}
                    placeholder="Value, e.g. Washed linen"
                    className={fieldClass}
                    aria-invalid={!spec.value.trim()}
                  />
                  {!disabled ? (
                    <button type="button" onClick={() => onSpecificationsChange(specifications.filter((_, i) => i !== index))} className={actionClass} aria-label={`Remove specification ${index + 1}`}>Remove</button>
                  ) : null}
                  {duplicate ? <p className="text-[11px] text-admin-wine sm:col-span-2">Specification names must be unique.</p> : null}
                </div>
              );
            })}
          </div>
        ) : <p className="mt-3 text-[11px] text-admin-subtle">No specifications added.</p>}
      </section>

      <section className="rounded-sm border border-admin-line bg-admin-linen/30 p-4" aria-labelledby="product-options-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 id="product-options-heading" className="text-xs font-semibold text-admin-obsidian">Product options</h3>
            <p className="mt-1 text-[11px] text-admin-muted">Options appear as selectable pills or colour swatches. Renaming a value also updates matching variants.</p>
          </div>
          {!disabled ? <button type="button" onClick={addOption} className={actionClass}>Add option group</button> : null}
        </div>
        {options.length ? (
          <div className="mt-3 space-y-3">
            {options.map((option, optionIndex) => {
              const duplicateKey = duplicateOptionKeys.has(option.key.trim().toLowerCase());
              return (
                <fieldset key={`${option.key}-${optionIndex}`} className="rounded-sm border border-admin-line bg-white p-3">
                  <legend className="sr-only">Option group {optionIndex + 1}</legend>
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)_auto]">
                    <label className="sr-only" htmlFor={`option-label-${optionIndex}`}>Option name</label>
                    <input
                      id={`option-label-${optionIndex}`}
                      value={option.label}
                      disabled={disabled}
                      onChange={(event) => onOptionsChange(options.map((item, i) => i === optionIndex ? { ...item, label: event.target.value } : item))}
                      placeholder="Option name, e.g. Colour"
                      className={fieldClass}
                    />
                    <label className="sr-only" htmlFor={`option-display-${optionIndex}`}>Option presentation</label>
                    <select
                      id={`option-display-${optionIndex}`}
                      value={option.display}
                      disabled={disabled}
                      onChange={(event) => onOptionsChange(options.map((item, i) => i === optionIndex ? { ...item, display: event.target.value as ProductOption['display'] } : item))}
                      className={fieldClass}
                    >
                      <option value="pill">Selectable pills</option>
                      <option value="swatch">Colour swatches</option>
                    </select>
                    {!disabled ? <button type="button" onClick={() => onOptionsChange(options.filter((_, i) => i !== optionIndex))} className={actionClass}>Remove group</button> : null}
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-admin-subtle">
                    Variant identifier: {option.key || 'required'}
                    {duplicateKey ? <span className="ml-2 text-admin-wine">Identifiers must be unique.</span> : null}
                  </p>
                  <div className="mt-3 space-y-2">
                    {option.values.map((value, valueIndex) => (
                      <div key={`${value.value}-${valueIndex}`} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_auto]">
                        <label className="sr-only" htmlFor={`option-value-${optionIndex}-${valueIndex}`}>Option value</label>
                        <input
                          id={`option-value-${optionIndex}-${valueIndex}`}
                          value={value.value}
                          disabled={disabled}
                          onChange={(event) => {
                            onOptionValueRename?.(option.key, value.value, event.target.value);
                            onOptionsChange(options.map((item, i) => i === optionIndex ? {
                              ...item,
                              values: item.values.map((entry, j) => j === valueIndex ? { ...entry, value: event.target.value } : entry)
                            } : item));
                          }}
                          placeholder="Value, e.g. Ivory"
                          className={fieldClass}
                          aria-invalid={!value.value.trim() || option.values.some((other, i) => i !== valueIndex && other.value.trim().toLowerCase() === value.value.trim().toLowerCase())}
                        />
                        {option.display === 'swatch' ? (
                          <label className="flex items-center gap-2 rounded-sm border border-admin-line px-2">
                            <span className="text-[10px] text-admin-muted">Colour</span>
                            <input
                              type="color"
                              aria-label={`Colour for ${value.value || `option ${valueIndex + 1}`}`}
                              value={/^#[0-9a-f]{6}$/i.test(value.hex ?? '') ? value.hex! : '#777777'}
                              disabled={disabled}
                              onChange={(event) => onOptionsChange(options.map((item, i) => i === optionIndex ? {
                                ...item,
                                values: item.values.map((entry, j) => j === valueIndex ? { ...entry, hex: event.target.value.toUpperCase() } : entry)
                              } : item))}
                              className="h-7 w-8 cursor-pointer border-0 bg-transparent p-0 disabled:cursor-not-allowed"
                            />
                          </label>
                        ) : <span aria-hidden />}
                        {!disabled ? (
                          <div className="flex gap-1">
                            <button type="button" className={actionClass} disabled={valueIndex === 0} onClick={() => {
                              const values = [...option.values];
                              [values[valueIndex - 1], values[valueIndex]] = [values[valueIndex], values[valueIndex - 1]];
                              onOptionsChange(options.map((item, i) => i === optionIndex ? { ...item, values } : item));
                            }} aria-label={`Move option value ${valueIndex + 1} up`}>↑</button>
                            <button type="button" className={actionClass} disabled={valueIndex === option.values.length - 1} onClick={() => {
                              const values = [...option.values];
                              [values[valueIndex + 1], values[valueIndex]] = [values[valueIndex], values[valueIndex + 1]];
                              onOptionsChange(options.map((item, i) => i === optionIndex ? { ...item, values } : item));
                            }} aria-label={`Move option value ${valueIndex + 1} down`}>↓</button>
                            <button type="button" className={actionClass} onClick={() => onOptionsChange(options.map((item, i) => i === optionIndex ? { ...item, values: item.values.filter((_, j) => j !== valueIndex) } : item))} aria-label={`Remove option value ${valueIndex + 1}`}>×</button>
                          </div>
                        ) : null}
                      </div>
                    ))}
                    {!disabled ? (
                      <button type="button" onClick={() => onOptionsChange(options.map((item, i) => i === optionIndex ? { ...item, values: [...item.values, { value: '' }] } : item))} className="text-[11px] font-medium text-admin-wine hover:underline">
                        Add value
                      </button>
                    ) : null}
                  </div>
                </fieldset>
              );
            })}
          </div>
        ) : <p className="mt-3 text-[11px] text-admin-subtle">No selectable options added.</p>}
      </section>
    </div>
  );
}
