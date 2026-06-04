/**
 * Lightweight Web Audio mock used by the effects unit tests. Records node
 * creation and connections so tests can assert graph wiring and param writes
 * without a real AudioContext.
 *
 * NOTE: not a test file — excluded by jest `testMatch` (no `.test`/`.spec`).
 */

export interface MockAudioParam {
  value: number;
  setValueAtTime: jest.Mock;
}

function createParam(defaultValue = 0): MockAudioParam {
  const param: MockAudioParam = {
    value: defaultValue,
    setValueAtTime: jest.fn((v: number) => {
      param.value = v;
    }),
  };
  return param;
}

export interface MockNode {
  __type: string;
  connect: jest.Mock;
  disconnect: jest.Mock;
  connectedTo: MockNode[];
  gain?: MockAudioParam;
  delayTime?: MockAudioParam;
  buffer?: unknown;
}

function baseNode(type: string, extra: Partial<MockNode> = {}): MockNode {
  const node: MockNode = {
    __type: type,
    connectedTo: [],
    connect: jest.fn((dest: MockNode) => {
      node.connectedTo.push(dest);
    }),
    disconnect: jest.fn(() => {
      node.connectedTo.length = 0;
    }),
    ...extra,
  };
  return node;
}

export interface MockAudioContext {
  sampleRate: number;
  currentTime: number;
  destination: MockNode;
  createGain: jest.Mock;
  createDelay: jest.Mock;
  createConvolver: jest.Mock;
  createBuffer: jest.Mock;
  gains: MockNode[];
  delays: MockNode[];
  convolvers: MockNode[];
}

export function createMockContext(): MockAudioContext {
  const gains: MockNode[] = [];
  const delays: MockNode[] = [];
  const convolvers: MockNode[] = [];

  const ctx: MockAudioContext = {
    sampleRate: 44100,
    currentTime: 0,
    destination: baseNode('destination'),
    gains,
    delays,
    convolvers,
    createGain: jest.fn(() => {
      const node = baseNode('gain', { gain: createParam(1) });
      gains.push(node);
      return node;
    }),
    createDelay: jest.fn(() => {
      const node = baseNode('delay', { delayTime: createParam(0) });
      delays.push(node);
      return node;
    }),
    createConvolver: jest.fn(() => {
      const node = baseNode('convolver', { buffer: null });
      convolvers.push(node);
      return node;
    }),
    createBuffer: jest.fn((channels: number, length: number, sampleRate: number) => ({
      length,
      sampleRate,
      numberOfChannels: channels,
      getChannelData: () => new Float32Array(length),
    })),
  };

  return ctx;
}

/** True when `from` has an outgoing connection to `to`. */
export function isConnected(from: MockNode, to: MockNode): boolean {
  return from.connectedTo.includes(to);
}
