"""Light Array Rev C host driver, Python 3 + smbus2 on Linux.

Protocol-tested against a simulated bus; NOT tested on physical hardware.
All delays/timeouts use a monotonic clock. Only one process may own the I2C bus.
Power the host bus at 3.3 V. External excitation uses a separate interlocked 5 V rail.
"""
import argparse
import json
import struct
import time
from contextlib import contextmanager

ADDRESSES = {"AS7343": 0x39, "ADS1115": 0x48, "AS7265x": 0x49,
             "LTR390": 0x53, "VCNL4040": 0x60, "TLC59116": 0x61}
LEDS = ("365nm", "405nm", "white", "850nm", "940nm", "1050nm",
        "1200nm", "1300nm", "1460nm", "1550nm", "1650nm")
TRIAD_NM = ((610, 680, 730, 760, 810, 860), (560, 585, 645, 705, 900, 940),
            (410, 435, 460, 485, 510, 535))
AS7343_CHANNELS = ("FZ", "FY", "FXL", "NIR", "CLEAR_1", "FD_1",
                   "F2", "F3", "F4", "F6", "CLEAR_2", "FD_2",
                   "F1", "F7", "F8", "F5", "CLEAR_3", "FD_3")

def require(condition, message):
    """Keep hardware identity/readback checks active under python -O."""
    if not condition:
        raise RuntimeError(message)

class LinuxBus:
    """Raw combined I2C transactions (supports the AS7343 37-byte latch read)."""
    def __init__(self, number=1):
        from smbus2 import SMBus, i2c_msg
        self.bus, self.msg = SMBus(number), i2c_msg
    def read(self, address, register, count=1):
        w, r = self.msg.write(address, [register]), self.msg.read(address, count)
        self.bus.i2c_rdwr(w, r)
        return bytes(r)
    def write(self, address, register, data):
        self.bus.i2c_rdwr(self.msg.write(address, bytes([register]) + bytes(data)))
    def close(self):
        self.bus.close()

class LightArray:
    def __init__(self, bus, sleep=time.sleep, clock=time.monotonic):
        self.bus, self.sleep, self.clock = bus, sleep, clock
    def r8(self, a, r): return self.bus.read(a, r)[0]
    def w8(self, a, r, value): self.bus.write(a, r, [value])
    def r16(self, a, r, endian="little"):
        return int.from_bytes(self.bus.read(a, r, 2), endian)
    def w16(self, a, r, value, endian="little"):
        self.bus.write(a, r, value.to_bytes(2, endian))
    def wait(self, predicate, timeout=2.0, description="data ready"):
        end = self.clock() + timeout
        while not predicate():
            if self.clock() >= end: raise TimeoutError(description)
            self.sleep(.002)
    def vread(self, register):
        a = 0x49
        if self.r8(a, 0) & 1: self.r8(a, 2)  # discard stale RX
        self.wait(lambda: not self.r8(a, 0) & 2, description="AS7265x TX busy")
        self.w8(a, 1, register)
        self.wait(lambda: self.r8(a, 0) & 1, description="AS7265x RX empty")
        return self.r8(a, 2)
    def vwrite(self, register, value):
        a = 0x49
        self.wait(lambda: not self.r8(a, 0) & 2, description="AS7265x TX busy")
        self.w8(a, 1, register | 0x80)
        self.wait(lambda: not self.r8(a, 0) & 2, description="AS7265x TX busy")
        self.w8(a, 1, value)
    def all_off(self):
        # Individual writes avoid dependency on TLC auto-increment modes.
        errors = []
        for r in range(0x14, 0x18):
            try: self.w8(0x61, r, 0)
            except OSError as exc: errors.append(exc)
        if errors:
            raise OSError("LED shutdown could not be confirmed; open J4 interlock") from errors[0]
    def init_leds(self):
        self.all_off()
        for r in range(2, 0x12): self.w8(0x61, r, 0)
        self.w8(0x61, 0x1C, 0xFF)  # approximately 11.1 mA, REXT = 1.69k (Rev C)
        self.w8(0x61, 0, 0)  # oscillator ON, group/subaddress responses OFF
        self.sleep(.001)
        require(self.r8(0x61, 0) == 0, "TLC59116 MODE1 readback")
        require(self.r8(0x61, 0x1C) == 0xFF, "TLC59116 IREF readback")
    def led(self, index=None, pwm=None):
        """One external LED at a time. DC drive by default; optional 0..255 PWM."""
        if index is not None and (not isinstance(index, int) or not 0 <= index < 11):
            raise ValueError("LED index must be 0..10 or None")
        if pwm is not None and (not isinstance(pwm, int) or not 0 <= pwm <= 255):
            raise ValueError("PWM must be 0..255")
        self.all_off()
        if index is None: return
        mode = 1
        if pwm is not None:
            self.w8(0x61, 2 + index, pwm)
            mode = 2
        reg, value = 0x14 + index // 4, mode << (2 * (index % 4))
        try:
            self.w8(0x61, reg, value)
            require(self.r8(0x61, reg) == value, "LEDOUT readback mismatch")
        except Exception:
            self.all_off()
            raise
    @contextmanager
    def excitation(self, index):
        try:
            self.led(index)
            self.sleep(.02)
            yield
        finally:
            self.all_off()
    def initialize(self):
        self.init_leds()  # fail OFF before probing the optical sensors
        # Probe actual chip IDs, not just ACK responses.
        self.w8(0x39, 0xBF, 0x10)
        as_id = self.r8(0x39, 0x5A)
        self.w8(0x39, 0xBF, 0)
        require(as_id == 0x81, f"AS7343 ID {as_id:#x}")
        require(self.r8(0x53, 6) & 0xF0 == 0xB0, "LTR390 ID")
        require(self.r16(0x60, 0x0C) == 0x0186, "VCNL4040 ID")
        require(self.vread(0) == 0x40, "AS7265x firmware boot/device type")
        hw_revision = self.vread(1)
        require(self.vread(0x4F) & 0x30 == 0x30, "Both AS7265x slaves must boot")
        for dev in range(3):
            self.vwrite(0x4F, dev)
            self.vwrite(7, 0)  # all unused Triad LED outputs OFF
        self.vwrite(0x4F, 0)
        self.vwrite(5, 35)  # conservatively allow 2 banks x 36 x 2.8 ms
        self.w8(0x39, 0x80, 1)  # PON, spectral engine disabled during setup
        self.sleep(.01)
        self.w8(0x39, 0x81, 29)
        self.w16(0x39, 0xD4, 599)  # 50.04 ms per auto-SMUX cycle
        self.w8(0x39, 0xC6, 3)    # 4x gain, no aggressive fixed 256x default
        self.w8(0x39, 0xD6, 0x60) # all three automatic SMUX cycles
        self.w8(0x53, 0, 0)
        self.w8(0x53, 4, 0x22)   # 18-bit, 100 ms integration / repetition
        self.w8(0x53, 5, 1)      # 3x gain
        self.w16(0x60, 0, 0)     # ALS enabled, 80 ms integration
        self.w16(0x60, 3, 0x0801) # PS OFF, 16-bit mode
        self.w16(0x60, 4, 0x0008) # white enabled, 50mA LED, active force
        voltage = self.adc(6)["volts"] * 2
        require(3.0 < voltage < 3.6, f"VA3V3 supply {voltage:.3f} V")
        return {"addresses": {k: hex(v) for k, v in ADDRESSES.items()},
                "AS7265x_hw_revision": hw_revision, "VA3V3_V": voltage}
    def triad(self):
        self.vwrite(0x4F, 0)
        self.vwrite(4, 0x2C) # 16x, one-shot all six per chip
        self.sleep(.21)
        self.wait(lambda: self.vread(4) & 2, description="Triad integration")
        raw, calibrated, temperatures = {}, {}, []
        for device in range(3):
            self.vwrite(0x4F, device)
            data = bytes(self.vread(r) for r in range(8, 20))
            cal = bytes(self.vread(r) for r in range(0x14, 0x2C))
            raw.update(zip(TRIAD_NM[device], struct.unpack(">6H", data)))
            calibrated.update(zip(TRIAD_NM[device], struct.unpack(">6f", cal)))
            temperatures.append(self.vread(6))
        self.vwrite(0x4F, 0)
        return {"raw": raw, "factory_calibrated": calibrated,
                "temperatures_C": temperatures, "gain": 16, "integration_register": 35}
    def as7343(self):
        self.w8(0x39, 0x80, 1)
        self.w8(0x39, 0x80, 3)
        try:
            self.sleep(.18)  # 3 x 50.04 ms plus startup margin
            self.wait(lambda: self.r8(0x39, 0x90) & 0x40, description="AS7343 integration")
            # Datasheet: reading ASTATUS latches ALL 36 bytes, read consecutively.
            data = self.bus.read(0x39, 0x94, 37)
            return {"raw": dict(zip(AS7343_CHANNELS, struct.unpack("<18H", data[1:]))),
                    "astatus": data[0], "saturated": bool(data[0] & 0x80),
                    "gain_code": data[0] & 15, "cycle_ms": 50.04}
        finally: self.w8(0x39, 0x80, 1)
    def ltr390(self, uv):
        self.w8(0x53, 0, 0)
        self.w8(0x53, 0, 0x0A if uv else 2)
        try:
            self.sleep(.12)
            self.wait(lambda: self.r8(0x53, 7) & 8, description="LTR390 integration")
            return int.from_bytes(self.bus.read(0x53, 0x10 if uv else 0x0D, 3), "little") & 0xFFFFF
        finally: self.w8(0x53, 0, 0)
    def adc(self, mux=0):
        if mux not in (0, 6): raise ValueError("Use differential TIA (0) or VA3V3/2 (6)")
        config = 0x8583 | (mux << 12)  # single-shot, +/-2.048V, 128 SPS, comparator OFF
        self.w16(0x48, 1, config, "big")
        self.wait(lambda: self.r16(0x48, 1, "big") & 0x8000, description="ADS1115 conversion")
        raw = int.from_bytes(self.bus.read(0x48, 0, 2), "big", signed=True)
        return {"raw": raw, "volts": raw * .0000625, "near_full_scale": abs(raw) > 32000}
    def proximity(self):
        self.all_off()
        try:
            self.w16(0x60, 3, 0x0800)
            self.w16(0x60, 4, 0x000C)  # active-force single proximity pulse
            self.sleep(.05)
            return self.r16(0x60, 8)
        finally: self.w16(0x60, 3, 0x0801)
    def inga_as(self):
        value = self.adc()
        supply = self.adc(6)["volts"] * 2
        require(3.0 < supply < 3.6, f"VA3V3 supply {supply:.3f} V")
        # The amplifier can hit a supply rail before the +/-2.048V ADC clips.
        # Use a conservative 100mV output-headroom allowance; validate on hardware.
        value["analog_supply_V"] = supply
        value["tia_near_rail"] = abs(value["volts"]) >= supply / 2 - .10
        value["equivalent_photocurrent_A"] = value["volts"] / 100000
        return value
    def capture(self):
        start = self.clock()
        triad = self.triad()
        multispectral = self.as7343()
        uv, als = self.ltr390(True), self.ltr390(False)
        swir = self.inga_as()
        # Not absolute irradiance: needs per-LED white/dark calibration and geometry.
        return {"start_monotonic_s": start, "end_monotonic_s": self.clock(),
                "triad": triad, "as7343": multispectral, "uv_raw": uv, "ltr_als_raw": als,
                "vcnl_als_raw": self.r16(0x60, 9), "vcnl_white_raw": self.r16(0x60, 10),
                "ingaas": swir}
    def sweep(self):
        results = []
        for index in (None, *range(11)):
            with self.excitation(index):
                results.append({"excitation": "dark" if index is None else LEDS[index],
                                "data": self.capture()})
        return {"samples": results, "proximity_940nm_separate": self.proximity()}

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--bus", type=int, default=1)
    ap.add_argument("--sweep", action="store_true", help="Run dark + each of 11 LEDs; close opaque enclosure first")
    ap.add_argument("--output", default="light-array-capture.json")
    args = ap.parse_args()
    bus = LinuxBus(args.bus)
    board = LightArray(bus)
    try:
        info = board.initialize()
        data = board.sweep() if args.sweep else {"dark": board.capture()}
        with open(args.output, "w") as f:
            json.dump({"identity": info, "data": data}, f, indent=2, allow_nan=False)
        print("Saved", args.output)
    finally:
        try: board.all_off()
        finally: bus.close()

if __name__ == "__main__": main()
