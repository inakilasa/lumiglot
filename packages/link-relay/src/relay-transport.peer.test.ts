// The adapter under a real LinkPeer: a room closing the connection ends in the link's own
// backoff and reconnection (the adapter never reconnects by itself).
import { deriveRoomKeys, LinkPeer, randomId, webRandom } from "@lumiglot/link";
import { describe, expect, it } from "vitest";
import { createRelayTransport, type RelayCloseReason, type SocketLike } from "./relay-transport.js";
import { CLOSE } from "./room-protocol.js";

class FakeSocket implements SocketLike {
  readyState = 0;
  bufferedAmount = 0;
  sent: string[] = [];
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  send(data: string): void {
    this.sent.push(data);
  }
  close(): void {
    this.readyState = 3;
  }
}

describe("relay transport under LinkPeer", () => {
  it("a room refusal goes standalone once, then the link reconnects after its backoff", async () => {
    let now = 1_000_000;
    const sockets: FakeSocket[] = [];
    const reasons: RelayCloseReason[] = [];
    const transport = createRelayTransport({
      relayUrl: "https://relay.test",
      createSocket: () => {
        const socket = new FakeSocket();
        sockets.push(socket);
        return socket;
      },
      every: () => () => undefined,
      now: () => now,
      onClosed: (reason) => reasons.push(reason),
    });
    const peer = new LinkPeer({
      keys: await deriveRoomKeys(webRandom(32)),
      transport,
      deviceId: randomId(webRandom),
      roles: ["remote"],
      label: "phone",
      now: () => now,
      random: webRandom,
    });
    peer.pair();
    expect(sockets).toHaveLength(1);
    const first = sockets[0] as FakeSocket;
    first.readyState = 1;
    first.onopen?.({});
    await peer.settled();
    expect(first.sent.length).toBeGreaterThan(0); // discovery hello went out

    first.readyState = 3;
    first.onclose?.({ code: CLOSE.tooFast });
    expect(reasons).toEqual(["tooFast"]);
    expect(peer.state.phase).not.toBe("linked");
    expect(peer.state.phase).not.toBe("alone");

    now += 31_000; // past the longest backoff
    peer.tick();
    expect(sockets).toHaveLength(2);
    expect(reasons).toEqual(["tooFast"]);
    await peer.unlink();
    expect(peer.state.phase).toBe("alone");
  });
});
