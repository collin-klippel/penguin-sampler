jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));

jest.mock('../createImpulseResponse', () => ({
  createImpulseResponse: jest.fn(() => ({ id: 'mock-impulse' })),
}));

import { createImpulseResponse } from '../createImpulseResponse';
import { MasterFxBus } from '../MasterFxBus';
import { defaultMasterFxSettings } from '../../store/types';
import { createMockContext, type MockAudioContext } from '../effects/__tests__/mockAudioContext';

const mockedIr = createImpulseResponse as unknown as jest.Mock;

describe('MasterFxBus', () => {
  let ctx: MockAudioContext;

  beforeEach(() => {
    mockedIr.mockClear();
    ctx = createMockContext();
  });

  it('builds a delay + reverb chain with a max delay line', () => {
    const bus = new MasterFxBus(ctx as never);
    expect(ctx.createDelay).toHaveBeenCalledWith(2);
    expect(ctx.createConvolver).toHaveBeenCalled();
    expect(bus.getChain().map((c) => c.type)).toEqual(['delay', 'reverb']);
  });

  it('connects to destination only once', () => {
    const bus = new MasterFxBus(ctx as never);
    bus.connectToDestination();
    bus.connectToDestination();
    const toDestination = ctx.gains.filter((g) => g.connectedTo.includes(ctx.destination));
    expect(toDestination).toHaveLength(1);
  });

  it('drives the delay line from flat settings', () => {
    const bus = new MasterFxBus(ctx as never);
    bus.applySettings({
      ...defaultMasterFxSettings(),
      delayEnabled: true,
      delayMix: 0.5,
      delayTimeMs: 500,
      delayFeedback: 0.4,
    });
    expect(ctx.delays[0].delayTime!.value).toBeCloseTo(0.5);
  });

  it('generates an impulse response when reverb is active', () => {
    const bus = new MasterFxBus(ctx as never);
    mockedIr.mockClear();
    bus.applySettings({
      ...defaultMasterFxSettings(),
      reverbEnabled: true,
      reverbMix: 0.3,
      reverbSize: 2,
      reverbDecay: 2.5,
    });
    expect(mockedIr).toHaveBeenCalledWith(ctx, 2, 2.5);
    expect(ctx.convolvers[0].buffer).toEqual({ id: 'mock-impulse' });
  });

  it('clears the convolver buffer when reverb is disabled (default)', () => {
    const bus = new MasterFxBus(ctx as never);
    bus.applySettings(defaultMasterFxSettings());
    expect(ctx.convolvers[0].buffer).toBeNull();
  });

  it('preserves the last applied settings via getSettings', () => {
    const bus = new MasterFxBus(ctx as never);
    const settings = { ...defaultMasterFxSettings(), delayEnabled: true, delayMix: 0.7 };
    bus.applySettings(settings);
    expect(bus.getSettings()).toEqual(settings);
  });
});
