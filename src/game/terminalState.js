/**
 * Explicit terminal-state resolution guard for simulation runs.
 *
 * Ensures that once a run's victory is processed or its loss is declined,
 * neither repeated ticker frames nor Home -> Progression Map -> Back
 * navigation can re-trigger rewards or reopen the loss/revive modal for
 * the same resolved run.
 */
export function createTerminalStateController() {
  let currentSim = null;
  let victoryProcessed = false;
  let lossModalOpen = false;
  let lossDeclined = false;

  function reset(sim = null) {
    currentSim = sim;
    victoryProcessed = false;
    lossModalOpen = false;
    lossDeclined = false;
  }

  function shouldProcessTerminal(sim, { hasActiveFlowScreen = false, hasActiveModal = false } = {}) {
    if (!sim || hasActiveFlowScreen || hasActiveModal) return null;
    if (sim !== currentSim) {
      reset(sim);
    }

    if (sim.state === 'won') {
      if (victoryProcessed) return null;
      victoryProcessed = true;
      return 'won';
    }

    if (sim.state === 'lost') {
      if (lossDeclined || lossModalOpen) return null;
      lossModalOpen = true;
      return 'lost';
    }

    return null;
  }

  function markVictoryHome(sim) {
    victoryProcessed = true;
    if (sim && sim.state === 'won') {
      sim.state = 'resolved';
    }
  }

  function markLossRevived(sim) {
    if (sim && sim !== currentSim) {
      reset(sim);
    }
    lossModalOpen = false;
    lossDeclined = false;
  }

  function markLossDeclined(sim) {
    lossModalOpen = false;
    lossDeclined = true;
    if (sim && sim.state === 'lost') {
      sim.state = 'resolved';
    }
  }

  function getStatus() {
    return {
      victoryProcessed,
      lossModalOpen,
      lossDeclined,
      simState: currentSim ? currentSim.state : null,
    };
  }

  return {
    reset,
    shouldProcessTerminal,
    markVictoryHome,
    markLossRevived,
    markLossDeclined,
    getStatus,
  };
}
