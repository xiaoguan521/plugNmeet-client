import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './icons';

interface Props {
  title: string;
  children: ReactNode;
  close: () => void;
  done?: boolean;
  open?: boolean;
  side?: boolean;
}

export function Sheet({ title, children, close, done, open = true, side }: Props) {
  const start = useRef<number | undefined>(undefined);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!side || !viewport) return;
    const resize = () => {
      const inset = window.innerHeight - viewport.height - viewport.offsetTop;
      ref.current?.style.setProperty('--mm-keyboard', Math.max(0, inset) + 'px');
    };
    resize();
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', resize);
    return () => {
      viewport.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', resize);
    };
  }, [side]);

  return (
    <Dialog
      open={open}
      onClose={close}
      unmount={false}
      className="mm-overlay dark"
      aria-label={title}
    >
      <div className="mm-shade" ref={ref}>
        <DialogPanel className={'mm-sheet' + (side ? ' mm-side' : '')}>
          <div
            className="mm-grip"
            aria-hidden="true"
            onPointerDown={(e) => {
              start.current = e.clientY;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerUp={(e) => {
              if (start.current !== undefined && e.clientY - start.current >= 48) close();
              start.current = undefined;
            }}
          />
          {!side && (
            <div className="mm-sheet-title">
              <DialogTitle>{title}</DialogTitle>
              <button
                type="button"
                aria-label={done ? '完成' : '关闭'}
                onClick={close}
                data-autofocus
              >
                {done ? '完成' : <Icon name="close" />}
              </button>
            </div>
          )}
          <div className="mm-sheet-body">{children}</div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
