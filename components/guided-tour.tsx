"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import type { Driver, DriveStep } from 'driver.js';
import { contextTour, documentTour, mainTour, TOUR_STORAGE_KEY, type TourKind, type TourView } from '@/lib/tour-steps';
import { visibleTourTarget, waitForTourTarget } from '@/lib/tour-targets';

export type GuidedTourHandle = { start: (kind: TourKind) => void };

export function GuidedTour({ ref, account, bankProfile, view, navigate, disabled }: {
  ref: Ref<GuidedTourHandle>; account: boolean; bankProfile?: string; view: TourView;
  navigate: (view: TourView) => void; disabled: boolean;
}) {
  const [notice, setNotice] = useState('');
  const instance = useRef<Driver | null>(null);
  const request = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const lifecycle = generation;
    return () => { mounted.current = false; lifecycle.current++; request.current?.abort(); instance.current?.destroy(); };
  }, []);
  useEffect(() => { if (disabled) { generation.current++; request.current?.abort(); instance.current?.destroy(); } }, [disabled]);
  function dismiss(status: string) {
    try { localStorage.setItem(TOUR_STORAGE_KEY, status); } catch { /* Tour works without storage. */ }
  }
  async function start(kind: TourKind) {
    if (disabled) return;
    if (document.querySelector('[data-tour-busy="true"]')) {
      setNotice('Aguarde o processamento terminar para abrir a ajuda.'); return;
    }
    if (kind === 'main' && document.querySelector('[data-tour-draft="true"]')) {
      setNotice('Conclua a revisão do arquivo antes de navegar pelo tour completo. Você pode usar “Como importar e revisar um documento?” sem sair desta tela.'); return;
    }
    instance.current?.destroy();
    request.current?.abort();
    const session = ++generation.current;
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    if (kind === 'main') dismiss('seen');
    setNotice('');
    try {
      const { driver } = await import('driver.js');
      if (!mounted.current || session !== generation.current) return;
      const exists = (id: string) => Boolean(visibleTourTarget(id));
      const plan = kind === 'main' ? mainTour(account, bankProfile)
        : kind === 'document' ? documentTour(account, exists)
        : contextTour(view, account, exists, bankProfile);
      let current = 0;
      let activeView = view;
      let moving = false;
      let resizeFrame = 0;
      const resize = () => {
        cancelAnimationFrame(resizeFrame);
        resizeFrame = requestAnimationFrame(() => {
          const id = plan[current].target;
          if (!moving && tour.isActive() && id) {
            const target = visibleTourTarget(id);
            if (target === steps[current].element) return;
            steps[current].element = target;
            tour.drive(current);
          }
        });
      };
      const steps: DriveStep[] = plan.map((step, index) => ({
        popover: {
          title: step.title, description: step.description,
          showButtons: index ? ['previous', 'next', 'close'] : ['next', 'close'],
          nextBtnText: kind === 'main' && index === 0 ? 'Começar' : index === plan.length - 1 ? 'Finalizar' : 'Próximo',
          progressText: `${index + 1} de ${plan.length}`,
        },
      }));
      const tour = driver({
        steps, animate: false, smoothScroll: false, disableActiveInteraction: true,
        allowPageInteraction: false, overlayClickBehavior: 'none', overlayOpacity: 0.55,
        popoverClass: 'finance-tour', stageRadius: 12, stagePadding: 6,
        showProgress: true, prevBtnText: 'Voltar', doneBtnText: 'Finalizar', closeBtnLabel: kind === 'main' ? 'Pular tour' : 'Fechar ajuda',
        onNextClick: () => {
          if (moving) return;
          if (current === plan.length - 1) {
            if (kind === 'main') dismiss('completed');
            tour.destroy();
          } else void go(current + 1);
        },
        onCloseClick: () => {
          if (kind === 'main') dismiss('dismissed');
          tour.destroy();
        },
        onPrevClick: () => { if (current > 0) void go(current - 1); },
        onElementMissing: () => false,
        onPopoverRender: popover => {
          popover.wrapper.setAttribute('aria-modal', 'true');
          popover.progress.id = 'tour-step-progress';
          popover.wrapper.setAttribute('aria-describedby', `${popover.description.id} ${popover.progress.id}`);
          popover.title.setAttribute('role', 'heading');
          popover.title.setAttribute('aria-level', '2');
          const shell = document.querySelector('.fp-shell');
          if (shell) {
            const styles = getComputedStyle(shell);
            popover.wrapper.style.colorScheme = styles.colorScheme;
            for (const token of ['--paper', '--ink', '--border', '--muted', '--green', '--fp-hover', '--fp-fill']) {
              popover.wrapper.style.setProperty(token, styles.getPropertyValue(token));
            }
          }
          popover.closeButton.textContent = kind === 'main' ? 'Pular' : 'Fechar';
          if (kind === 'main' && current === plan.length - 1) {
            const replay = document.createElement('button');
            replay.type = 'button'; replay.className = 'tour-replay'; replay.textContent = 'Rever tour';
            replay.onclick = () => { void go(0); };
            popover.description.append(replay);
          }
        },
        onDestroyed: (_element, _step, { reason }) => {
          if (kind === 'main' && reason === 'escape') dismiss('dismissed');
          request.current?.abort();
          window.removeEventListener('resize', resize); cancelAnimationFrame(resizeFrame);
          instance.current = null;
          queueMicrotask(() => {
            if (!mounted.current || session !== generation.current) return;
            const focus = returnFocus?.isConnected ? returnFocus : visibleTourTarget('help');
            focus?.focus({ preventScroll: true });
          });
        },
      });
      instance.current = tour;
      async function go(index: number) {
        if (moving || !mounted.current || session !== generation.current) return;
        moving = true;
        request.current?.abort();
        const controller = new AbortController(); request.current = controller;
        const step = plan[index];
        if (step.view && step.view !== activeView) {
          navigate(step.view);
          activeView = step.view;
        }
        const target = step.target ? await waitForTourTarget(step.target, controller.signal) : undefined;
        if (controller.signal.aborted || !mounted.current || session !== generation.current) { moving = false; return; }
        current = index;
        // Missing conditional targets become a readable centered explanation, never a broken spotlight.
        steps[index].element = target;
        tour.drive(index);
        moving = false;
      }
      await go(0);
      if (tour.isActive()) window.addEventListener('resize', resize);
    } catch {
      if (mounted.current && session === generation.current) {
        instance.current?.destroy();
        setNotice('Não foi possível abrir o tour. Tente novamente pelo botão de ajuda.');
      }
    }
  }
  useImperativeHandle(ref, () => ({ start: kind => { void start(kind); } }));
  return <>
    {notice && <p className="notice" role="status">{notice}</p>}
  </>;
}
