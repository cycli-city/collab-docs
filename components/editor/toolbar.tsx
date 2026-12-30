"use client";

import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import {
  Bold,
  Code,
  Italic,
  Link2,
  List,
  MessageSquarePlus,
  ListOrdered,
  Quote,
  Redo2,
  RemoveFormatting,
  Sparkles,
  Strikethrough,
  Underline,
  Undo2,
} from "lucide-react";
import { Popover, Toolbar as T } from "radix-ui";
import { type FormEvent, type ReactNode, useEffect, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from "@/components/ui/menu";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import { isSafeHref } from "@/lib/editor/content";

const isMacPlatform = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** "⌘B" on a Mac, "Ctrl+B" elsewhere. Rendered after hydration, since the server can't know. */
function useShortcut() {
  const mac = useSyncExternalStore(
    () => () => {},
    isMacPlatform,
    () => false,
  );
  return (key: string, shift = false, alt = false) =>
    mac ? `${alt ? "⌥" : ""}${shift ? "⇧" : ""}⌘${key}` : `Ctrl+${alt ? "Alt+" : ""}${shift ? "Shift+" : ""}${key}`;
}

type Block = "paragraph" | "h1" | "h2" | "h3";

/**
 * The formatting toolbar. Radix Toolbar gives it one tab stop with arrow-key movement, and
 * toggles report their state as aria-pressed, so it reads correctly in a screen reader.
 */
import { REWRITE_LABELS, type RewriteMode } from "./assistant-dialog";

export function EditorToolbar({
  editor,
  onComment,
  onRewrite,
}: {
  editor: Editor;
  onComment?: () => void;
  /** Present when the writing assistant is set up on this site. */
  onRewrite?: (mode: RewriteMode) => void;
}) {
  const shortcut = useShortcut();
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      code: e.isActive("code"),
      link: e.isActive("link"),
      bulletList: e.isActive("bulletList"),
      orderedList: e.isActive("orderedList"),
      blockquote: e.isActive("blockquote"),
      block: (e.isActive("heading", { level: 1 })
        ? "h1"
        : e.isActive("heading", { level: 2 })
          ? "h2"
          : e.isActive("heading", { level: 3 })
            ? "h3"
            : "paragraph") as Block,
      empty: e.state.selection.empty,
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const marks = (["bold", "italic", "underline", "strike", "code"] as const).filter((m) => state[m]);
  const lists = (["bulletList", "orderedList"] as const).filter((l) => state[l]);

  function setBlock(block: Block) {
    const chain = editor.chain().focus();
    if (block === "paragraph") chain.setParagraph().run();
    else chain.setHeading({ level: Number(block[1]) as 1 | 2 | 3 }).run();
  }

  return (
    <T.Root
      aria-label="Formatting"
      className="flex items-center gap-0.5 overflow-x-auto px-2 py-1.5 [scrollbar-width:none] sm:px-3"
    >
      <Item label="Undo" shortcut={shortcut("Z")} onClick={() => editor.chain().focus().undo().run()} disabled={!state.canUndo}>
        <Undo2 />
      </Item>
      <Item label="Redo" shortcut={shortcut("Z", true)} onClick={() => editor.chain().focus().redo().run()} disabled={!state.canRedo}>
        <Redo2 />
      </Item>
      <Divider />
      <label className="sr-only" htmlFor="block-style">
        Text style
      </label>
      <select
        id="block-style"
        value={state.block}
        onChange={(e) => setBlock(e.target.value as Block)}
        className="h-8 shrink-0 cursor-pointer rounded-md border border-transparent bg-transparent pr-7 pl-2 text-[13px] font-medium text-ink hover:bg-sunk focus:border-accent"
      >
        <option value="paragraph">Normal text</option>
        <option value="h1">Heading 1</option>
        <option value="h2">Heading 2</option>
        <option value="h3">Heading 3</option>
      </select>
      <Divider />
      <T.ToggleGroup type="multiple" value={marks} aria-label="Text formatting" className="flex shrink-0 gap-0.5">
        <Toggle value="bold" label="Bold" shortcut={shortcut("B")} onClick={() => editor.chain().focus().toggleBold().run()}>
          <Bold />
        </Toggle>
        <Toggle value="italic" label="Italic" shortcut={shortcut("I")} onClick={() => editor.chain().focus().toggleItalic().run()}>
          <Italic />
        </Toggle>
        <Toggle value="underline" label="Underline" shortcut={shortcut("U")} onClick={() => editor.chain().focus().toggleUnderline().run()}>
          <Underline />
        </Toggle>
        <Toggle value="strike" label="Strikethrough" shortcut={shortcut("S", true)} onClick={() => editor.chain().focus().toggleStrike().run()}>
          <Strikethrough />
        </Toggle>
        <Toggle value="code" label="Inline code" shortcut={shortcut("E")} onClick={() => editor.chain().focus().toggleCode().run()}>
          <Code />
        </Toggle>
      </T.ToggleGroup>
      <Divider />
      <T.ToggleGroup type="multiple" value={lists} aria-label="Lists" className="flex shrink-0 gap-0.5">
        <Toggle value="bulletList" label="Bulleted list" shortcut={shortcut("8", true)} onClick={() => editor.chain().focus().toggleBulletList().run()}>
          <List />
        </Toggle>
        <Toggle value="orderedList" label="Numbered list" shortcut={shortcut("7", true)} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
          <ListOrdered />
        </Toggle>
      </T.ToggleGroup>
      <T.ToggleGroup type="multiple" value={state.blockquote ? ["blockquote"] : []} aria-label="Quote" className="flex shrink-0">
        <Toggle value="blockquote" label="Quote" shortcut={shortcut("B", true)} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
          <Quote />
        </Toggle>
      </T.ToggleGroup>
      <Divider />
      <LinkButton editor={editor} active={state.link} shortcut={shortcut("K")} />
      <Item
        label="Clear formatting"
        // Formatting only: links stay, and so do comment anchors, which unsetAllMarks would drop.
        onClick={() =>
          editor
            .chain()
            .focus()
            .unsetMark("bold")
            .unsetMark("italic")
            .unsetMark("underline")
            .unsetMark("strike")
            .unsetMark("code")
            .clearNodes()
            .run()
        }
      >
        <RemoveFormatting />
      </Item>
      {onComment ? (
        <>
          <Divider />
          <Item label="Comment" shortcut={shortcut("M", false, true)} onClick={onComment} disabled={state.empty}>
            <MessageSquarePlus />
          </Item>
        </>
      ) : null}
      {onRewrite ? (
        <Menu>
          <Tooltip label={state.empty ? "Select text to rewrite it with AI" : "Rewrite with AI"}>
            <MenuTrigger asChild disabled={state.empty}>
              <T.Button aria-label="Rewrite with AI" onMouseDown={keepEditorFocus} className={itemClass}>
                <Sparkles />
              </T.Button>
            </MenuTrigger>
          </Tooltip>
          <MenuContent align="start">
            <MenuLabel>Rewrite the selection</MenuLabel>
            {(Object.keys(REWRITE_LABELS) as RewriteMode[]).map((mode) => (
              <MenuItem key={mode} onSelect={() => onRewrite(mode)}>
                {REWRITE_LABELS[mode]}
              </MenuItem>
            ))}
          </MenuContent>
        </Menu>
      ) : null}
    </T.Root>
  );
}

/**
 * A mouse click on a toolbar button must not move focus out of the document: the cursor and
 * selection stay put, and typing straight after the click goes into the text, not the button.
 * Keyboard users still reach every button through the toolbar's own focus.
 */
const keepEditorFocus = (event: { preventDefault: () => void }) => event.preventDefault();

const itemClass = cn(
  "inline-flex size-8 shrink-0 items-center justify-center rounded-md text-ink-2 transition-colors [&_svg]:size-4",
  "hover:bg-sunk hover:text-ink disabled:pointer-events-none disabled:opacity-35",
  "data-[state=on]:bg-accent-soft data-[state=on]:text-accent-ink",
);

function Item({
  label,
  shortcut,
  onClick,
  disabled,
  children,
}: {
  label: string;
  shortcut?: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Tooltip label={label} shortcut={shortcut}>
      <T.Button aria-label={label} onMouseDown={keepEditorFocus} onClick={onClick} disabled={disabled} className={itemClass}>
        {children}
      </T.Button>
    </Tooltip>
  );
}

function Toggle({
  value,
  label,
  shortcut,
  onClick,
  children,
}: {
  value: string;
  label: string;
  shortcut?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Tooltip label={label} shortcut={shortcut}>
      {/* The editor owns the state; the group only reflects it, so clicks go straight to the command. */}
      <T.ToggleItem value={value} aria-label={label} onMouseDown={keepEditorFocus} onClick={onClick} className={itemClass}>
        {children}
      </T.ToggleItem>
    </Tooltip>
  );
}

function Divider() {
  return <T.Separator className="mx-1 h-5 w-px shrink-0 bg-line" />;
}

/** Adds, changes or removes a link on the selection. Only http, https and mailto are allowed. */
function LinkButton({ editor, active, shortcut }: { editor: Editor; active: boolean; shortcut: string }) {
  const [open, setOpen] = useState(false);
  const [href, setHref] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Ctrl/Cmd+K opens the link box, as in most editors.
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && editor.isFocused) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editor]);

  function onOpenChange(next: boolean) {
    if (next) {
      setHref((editor.getAttributes("link").href as string | undefined) ?? "");
      setError(null);
    }
    setOpen(next);
  }

  function apply(event: FormEvent) {
    event.preventDefault();
    const value = href.trim();
    if (!value) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      setOpen(false);
      return;
    }
    const url = /^[a-z][a-z\d+.-]*:/i.test(value) ? value : value.includes("@") && !value.includes("/") ? `mailto:${value}` : `https://${value}`;
    if (!isSafeHref(url)) {
      setError("Use a web address (https://…) or an email address.");
      return;
    }
    const chain = editor.chain().focus().extendMarkRange("link");
    if (editor.state.selection.empty && !active) {
      chain.insertContent({ type: "text", text: value, marks: [{ type: "link", attrs: { href: url } }] }).run();
    } else chain.setLink({ href: url }).run();
    setOpen(false);
  }

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Tooltip label={active ? "Edit link" : "Add link"} shortcut={shortcut}>
        <Popover.Trigger asChild>
          <T.Button aria-label={active ? "Edit link" : "Add link"} data-state={active ? "on" : "off"} className={itemClass}>
            <Link2 />
          </T.Button>
        </Popover.Trigger>
      </Tooltip>
      <Popover.Portal>
        <Popover.Content
          sideOffset={8}
          align="start"
          collisionPadding={12}
          className="z-50 w-80 rounded-xl border border-line bg-panel p-3 shadow-xl"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).querySelector("input")?.focus();
          }}
        >
          <form onSubmit={apply} noValidate>
            <label htmlFor="link-href" className="text-[13px] font-medium">
              Link to
            </label>
            <input
              id="link-href"
              value={href}
              onChange={(e) => {
                setHref(e.target.value);
                setError(null);
              }}
              placeholder="https://example.com"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "link-error" : undefined}
              className="mt-1.5 h-9 w-full rounded-lg border border-line-strong bg-panel px-2.5 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
            />
            {error ? (
              <p id="link-error" className="mt-1.5 text-[13px] text-bad">
                {error}
              </p>
            ) : null}
            <div className="mt-3 flex justify-end gap-2">
              {active ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    editor.chain().focus().extendMarkRange("link").unsetLink().run();
                    setOpen(false);
                  }}
                >
                  Remove link
                </Button>
              ) : null}
              <Button size="sm" variant="primary" type="submit">
                {active ? "Update" : "Add link"}
              </Button>
            </div>
          </form>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
