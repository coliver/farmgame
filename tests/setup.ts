// jsdom has no canvas back end: without a test's own stub, a canvas quietly draws and reads back
// nothing, instead of logging "not implemented" for every card picture.
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.toDataURL = () => '';
}
