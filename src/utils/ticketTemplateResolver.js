export const DEFAULT_TICKET_TEMPLATE = '/images/ticket-psd-template-clean.png';

const psdRenderCache = new Map();

export const isPsdFileUrl = (url) => {
  if (!url || typeof url !== 'string') return false;
  const cleanUrl = url.split('?')[0].split('#')[0].trim().toLowerCase();
  return cleanUrl.endsWith('.psd');
};

/**
 * Resolve the freshest event object for an order using the latest events lookup map.
 */
export const resolveOrderEvent = (order, eventsMap) => {
  const rawEvent = order?.event;
  if (!rawEvent) return {};

  const eventId = typeof rawEvent === 'string'
    ? rawEvent
    : rawEvent._id?.toString?.() || rawEvent._id;

  const latestEvent = eventId && eventsMap?.get ? eventsMap.get(String(eventId)) : null;

  if (typeof rawEvent === 'string') {
    return latestEvent || { _id: rawEvent };
  }

  if (!latestEvent) return rawEvent;

  return {
    ...rawEvent,
    ...latestEvent,
    ticketTemplateUrl: latestEvent.ticketTemplateUrl || rawEvent.ticketTemplateUrl || '',
    psdUrl: latestEvent.psdUrl || rawEvent.psdUrl || '',
  };
};

/**
 * Pick the best renderable template URL for an event (preferring rasterized image URLs over .psd).
 */
export const getTicketTemplateSource = (event, fallback = DEFAULT_TICKET_TEMPLATE) => {
  if (!event) return fallback;

  const candidates = [event.ticketTemplateUrl, event.psdUrl].filter(Boolean);
  const imageCandidate = candidates.find((url) => !isPsdFileUrl(url));
  if (imageCandidate) return imageCandidate;

  return candidates[0] || fallback;
};

/**
 * Rasterize a .psd buffer into a JPEG Blob (falling back to full layer composite if needed).
 */
export const extractPsdCanvasBlob = async (arrayBuffer) => {
  const { readPsd, initializeCanvas } = await import('ag-psd');
  initializeCanvas((width, height) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  });

  let psd = readPsd(arrayBuffer, { skipLayerImageData: true });
  if (!psd?.canvas) {
    psd = readPsd(arrayBuffer);
  }
  if (!psd?.canvas) return null;

  return new Promise((resolve) => psd.canvas.toBlob(resolve, 'image/jpeg', 0.92));
};

/**
 * Fetch and rasterize a remote .psd URL into an object URL (cached in memory).
 */
export const rasterizePsdUrlToDataUrl = async (psdUrl) => {
  if (!psdUrl) return null;
  if (psdRenderCache.has(psdUrl)) return psdRenderCache.get(psdUrl);

  const pending = (async () => {
    try {
      const response = await fetch(psdUrl);
      if (!response.ok) return null;
      const buffer = await response.arrayBuffer();
      const blob = await extractPsdCanvasBlob(buffer);
      if (!blob) return null;

      return await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch (err) {
      console.warn('Failed to rasterize PSD URL:', psdUrl, err);
      return null;
    }
  })();

  psdRenderCache.set(psdUrl, pending);
  return pending;
};
