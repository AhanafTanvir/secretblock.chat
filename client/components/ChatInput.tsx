import { ArrowUp } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MAX_MESSAGE_LENGTH } from '@/lib/types';

interface ChatInputProps {
  disabled: boolean;
  placeholder: string;
  onSend: (text: string) => boolean;
  onTyping: (isTyping: boolean) => void;
}

export function ChatInput({ disabled, placeholder, onSend, onTyping }: ChatInputProps) {
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (disabled) {
      setText(''); // a draft for one neighbor must not reach the next
    } else if (window.matchMedia('(pointer: fine)').matches) {
      inputRef.current?.focus(); // on phones this would pop the keyboard open
    }
  }, [disabled]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (disabled || !onSend(text)) return;
    setText('');
    inputRef.current?.focus();
  };

  return (
    <form
      onSubmit={submit}
      className={`glass-bar flex items-center gap-2 rounded-full py-1 pr-1 pl-4 transition-opacity duration-150 focus-within:border-white/25 ${
        disabled ? 'opacity-60' : ''
      }`}
    >
      <label htmlFor="message-input" className="sr-only">
        Message neighbor
      </label>
      {/* 16px text: anything smaller makes iOS Safari zoom in on focus */}
      <input
        ref={inputRef}
        id="message-input"
        type="text"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          onTyping(event.target.value.trim().length > 0);
        }}
        disabled={disabled}
        placeholder={placeholder}
        maxLength={MAX_MESSAGE_LENGTH}
        autoComplete="off"
        enterKeyHint="send"
        className="h-9 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-silver"
      />
      <button
        type="submit"
        aria-label="Send message"
        disabled={disabled || text.trim().length === 0}
        // Keeps focus in the input so the phone keyboard stays open
        onPointerDown={(event) => event.preventDefault()}
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-white/25 bg-linear-to-tr from-primary to-iris text-white shadow-[0_0_16px_rgb(99_102_241/0.45),inset_0_1px_1px_rgb(255_255_255/0.35)] transition duration-150 ease-spring not-disabled:hover:scale-105 not-disabled:active:scale-95 disabled:opacity-60"
      >
        <ArrowUp className="size-4" strokeWidth={2.25} aria-hidden="true" />
      </button>
    </form>
  );
}
