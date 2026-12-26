export const broadcaster = {
  hub: null,
  setHub(h) {
    this.hub = h;
  },
  broadcast(matchId, message) {
    if (this.hub) {
      this.hub.broadcast(matchId, message);
    }
  },
};
