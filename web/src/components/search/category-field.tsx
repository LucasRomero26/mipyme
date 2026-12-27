"use client";

import { type KeyboardEvent, type Ref, type RefCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { translator } from "@/i18n/dictionaries";
import type { Lang } from "@/i18n/lang";
import { categoryName, suggestCategories } from "@/lib/categories";
import type { Category } from "@/lib/categories-file";
import { formatInt } from "@/lib/format";
import "./category-field.css";
import { categoryLabel, useCategories } from "./use-categories";

const ANNOUNCE_DELAY_MS = 600;

type Props = {
  lang: Lang;
  id: string;
  placeholder: string;
  defaultText: string;
  defaultCategory: string;
  inputRef?: Ref<HTMLInputElement>;
  onPick?: (category: Category) => void;
  // A hint or error shown with the field, and whether it is an error.
  describedBy?: string;
  invalid?: boolean;
};

// The "What do you sell?" input as a WAI-ARIA combobox: free text searches process names (field q), and picking a
// suggested category sends its class instead (field c).
export function CategoryField({
  lang,
  id,
  placeholder,
  defaultText,
  defaultCategory,
  inputRef,
  onPick,
  describedBy,
  invalid,
}: Props) {
  const t = translator(lang);
  const listId = useId();
  const [wanted, setWanted] = useState(defaultCategory !== "");
  const { categories, index } = useCategories(wanted);
  const [typed, setTyped] = useState<string | null>(null);
  const [chosen, setChosen] = useState(defaultCategory);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [announcement, setAnnouncement] = useState("");
  const list = useRef<HTMLUListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const setInput = useMemo(() => bothRefs(input, inputRef), [inputRef]);

  const text = typed ?? (chosen ? categoryLabel(chosen, categories, lang) : defaultText);
  // The input is uncontrolled so that words typed before the page becomes interactive survive hydration; the
  // effects below keep its value in step with the text.
  const [initialText] = useState(text);
  const suggestions = useMemo(() => (index && open ? suggestCategories(index, text) : []), [index, open, text]);
  const expanded = suggestions.length > 0;

  // Screen readers hear how many suggestions there are once the typing pauses, not on every key.
  useEffect(() => {
    const message = !expanded
      ? ""
      : suggestions.length === 1
        ? t("catSuggestionOne")
        : t("catSuggestions", { n: formatInt(suggestions.length, lang) });
    const timer = window.setTimeout(() => setAnnouncement(message), ANNOUNCE_DELAY_MS);
    return () => clearTimeout(timer);
    // The dictionary for a language never changes while the page is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded, suggestions.length, lang]);

  // Words typed before the page became interactive never reached onChange: take them up once it is.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const early = input.current?.value;
      if (early === undefined || early === initialText) return;
      setTyped(early);
      setChosen("");
      setWanted(true);
      setOpen(document.activeElement === input.current);
    });
    return () => cancelAnimationFrame(frame);
    // Only once, on hydration.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A chosen category is named once the catalogue arrives, and a picked one replaces the typed words.
  useEffect(() => {
    // Not on mount: the input already shows the initial text, or words typed before hydration.
    if (input.current && typed === null && text !== initialText) input.current.value = text;
  }, [typed, text, initialText]);

  useEffect(() => {
    if (active >= 0) list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const pick = (category: Category) => {
    const name = categoryName(category, lang);
    if (input.current) input.current.value = name;
    setChosen(category.code);
    setTyped(name);
    setOpen(false);
    setActive(-1);
    onPick?.(category);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const count = suggestions.length;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (!open) setOpen(true);
        else if (count) setActive((a) => (a + 1) % count);
        break;
      case "ArrowUp":
        if (!count) return;
        event.preventDefault();
        setActive((a) => (a <= 0 ? count - 1 : a - 1));
        break;
      case "Enter":
        if (expanded && active >= 0) {
          event.preventDefault();
          pick(suggestions[active]);
        }
        break;
      case "Escape":
        // Also before the catalogue arrives, so the list does not open over the page once it does.
        if (expanded) event.preventDefault();
        setOpen(false);
        setActive(-1);
        break;
    }
  };

  const optionId = (index: number) => `${listId}-${index}`;

  return (
    <div className="combo">
      <input
        ref={setInput}
        id={id}
        name={chosen ? undefined : "q"}
        defaultValue={initialText}
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="search"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        aria-activedescendant={expanded && active >= 0 ? optionId(active) : undefined}
        onFocus={() => setWanted(true)}
        onChange={(event) => {
          setTyped(event.target.value);
          setChosen("");
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
      />
      {chosen && <input type="hidden" name="c" value={chosen} />}
      <ul ref={list} className="combo-list" id={listId} role="listbox" aria-label={t("catListLabel")} hidden={!expanded}>
        {suggestions.map((category, i) => (
          <li
            key={category.code}
            id={optionId(i)}
            role="option"
            aria-selected={i === active}
            // Keeps focus in the input, so picking with the mouse does not close the list before the click.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => pick(category)}
          >
            <span>{categoryName(category, lang)}</span>
            <small className="num">
              {category.openCount
                ? t("catOpenCount", { n: formatInt(category.openCount, lang) })
                : t("catPlannedOnly")}
            </small>
          </li>
        ))}
      </ul>
      <span className="visually-hidden" aria-live="polite">{announcement}</span>
    </div>
  );
}

function bothRefs<T>(own: Ref<T>, other: Ref<T> | undefined): RefCallback<T> {
  return (element) => {
    for (const ref of [own, other]) {
      if (typeof ref === "function") ref(element);
      else if (ref) ref.current = element;
    }
  };
}
