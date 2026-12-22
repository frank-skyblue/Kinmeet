/** Add/remove/change helpers for a list field that always keeps at least one (possibly empty) row. */
export const listHandlers = (items: string[], save: (next: string[]) => void) => ({
  onAdd: () => save([...items, '']),
  onRemove: (index: number) => {
    const next = items.filter((_, i) => i !== index);
    save(next.length > 0 ? next : ['']);
  },
  onChange: (index: number, value: string) =>
    save(items.map((item, i) => (i === index ? value : item))),
});

/** The list with blank rows dropped, as the server expects it. */
export const filledItems = (items: string[]) => items.filter((item) => item.trim() !== '');
