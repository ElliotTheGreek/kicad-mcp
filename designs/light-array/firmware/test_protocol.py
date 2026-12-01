"""Host-side protocol tests. These are not assembled-board acceptance tests."""
import struct
import unittest
from light_array import LightArray, ADDRESSES

class Bus:
    def __init__(self):
        self.reg, self.writes, self.reads = {}, [], []
        self.virtual, self.rx, self.pending, self.device = {}, None, None, 0
        self.time = 0
    def sleep(self, seconds): self.time += seconds
    def read(self, a, r, n=1):
        self.reads.append((a,r,n))
        if a == 0x49:
            if r == 0: return bytes([int(self.rx is not None)])
            if r == 2:
                result=self.rx;self.rx=None;return bytes([result])
        return self.reg.get((a,r),bytes(n))[:n]
    def write(self, a, r, data):
        data=bytes(data);self.writes.append((a,r,data));self.reg[a,r]=data
        if a == 0x49 and r == 1:
            val=data[0]
            if self.pending is not None:
                self.virtual[self.device,self.pending]=val
                if self.pending==0x4F:self.device=val
                self.pending=None
            elif val & 0x80: self.pending=val & 0x7F
            else:self.rx=self.virtual.get((self.device,val),0)

class ProtocolTests(unittest.TestCase):
    def setUp(self):
        self.bus=Bus();self.d=LightArray(self.bus,self.bus.sleep,lambda:self.bus.time)
    def test_unique_host_addresses(self):
        self.assertEqual(sorted(ADDRESSES.values()),[0x39,0x48,0x49,0x53,0x60,0x61])
    def test_all_eleven_dc_leds_independent(self):
        self.d.init_leds()
        self.assertEqual(self.bus.reg[0x61,0],b'\0')
        for led in range(11):
            self.d.led(led)
            decoded=[(self.bus.reg[0x61,0x14+i//4][0] >> (2*(i%4))) & 3 for i in range(16)]
            self.assertEqual(decoded,[int(i==led) for i in range(16)])
        self.d.all_off()
        self.assertTrue(all(self.bus.reg[0x61,r]==b'\0' for r in range(0x14,0x18)))
    def test_pwm_and_argument_validation(self):
        self.d.led(10,137)
        self.assertEqual(self.bus.reg[0x61,12],bytes([137]))
        self.assertEqual(self.bus.reg[0x61,0x16],b'\x20')
        for args in [(-1,), (11,), (0,256), (0,-1)]:
            with self.assertRaises(ValueError):self.d.led(*args)
    def test_exception_turns_off_leds(self):
        with self.assertRaises(RuntimeError):
            with self.d.excitation(0):raise RuntimeError('sensor failed')
        self.assertTrue(all(self.bus.reg[0x61,r]==b'\0' for r in range(0x14,0x18)))
    def test_virtual_protocol_and_slave_selection(self):
        self.d.vwrite(0x4F,2)
        self.d.vwrite(5,35)
        self.assertEqual(self.d.vread(5),35)
        self.assertEqual(self.bus.virtual[2,5],35)
        self.bus.rx=99
        self.assertEqual(self.d.vread(5),35) # stale byte must be discarded
    def test_adc_signed_big_endian_and_configuration(self):
        self.bus.reg[0x48,0]=(-1234).to_bytes(2,'big',signed=True)
        value=self.d.adc()
        self.assertEqual(self.bus.reg[0x48,1],b'\x85\x83')
        self.assertEqual(value['raw'],-1234)
        self.assertAlmostEqual(value['volts'],-.077125)
        self.d.adc(6);self.assertEqual(self.bus.reg[0x48,1],b'\xe5\x83')
    def test_as7343_atomic_latch_and_saturation(self):
        self.bus.reg[0x39,0x90]=b'\x40'
        self.bus.reg[0x39,0x94]=b'\x83'+struct.pack('<18H',*range(18))
        data=self.d.as7343()
        self.assertTrue(data['saturated'])
        self.assertEqual(data['raw']['F5'],15)
        self.assertIn((0x39,0x94,37),self.bus.reads)
        self.assertEqual(self.bus.reg[0x39,0x80],b'\x01')
    def test_uv_and_als_switching_little_endian(self):
        self.bus.reg[0x53,7]=b'\x08'
        self.bus.reg[0x53,0x10]=b'\x56\x34\x02'
        self.bus.reg[0x53,0x0D]=b'\x21\x43\x01'
        self.assertEqual(self.d.ltr390(True),0x23456)
        self.assertEqual(self.d.ltr390(False),0x14321)
        self.assertEqual(self.bus.reg[0x53,0],b'\0')
    def test_proximity_is_separate_and_shutdown(self):
        self.bus.reg[0x60,8]=b'\x34\x12'
        self.assertEqual(self.d.proximity(),0x1234)
        self.assertIn((0x60,4,b'\x0c\0'),self.bus.writes)
        self.assertEqual(self.bus.reg[0x60,3],b'\x01\x08')
    def test_timeout_is_bounded_and_stops_spectral_engine(self):
        with self.assertRaises(TimeoutError):self.d.as7343()
        self.assertLess(self.bus.time,2.3)
        self.assertEqual(self.bus.reg[0x39,0x80],b'\x01')
    def test_bad_sensor_id_aborts_with_emitters_off(self):
        with self.assertRaisesRegex(RuntimeError,'AS7343 ID'):
            self.d.initialize()
        self.assertTrue(all(self.bus.reg[0x61,r]==b'\0' for r in range(0x14,0x18)))
        self.assertNotIn((0x39,0x80,b'\x03'),self.bus.writes)
    def test_shutdown_attempts_remaining_banks_after_bus_error(self):
        write=self.bus.write
        def fail_first(a,r,data):
            if a==0x61 and r==0x14: raise OSError('NACK')
            write(a,r,data)
        self.bus.write=fail_first
        with self.assertRaisesRegex(OSError,'open J4'):
            self.d.all_off()
        self.assertTrue(all(self.bus.reg[0x61,r]==b'\0' for r in range(0x15,0x18)))
    def test_led_readback_failure_attempts_shutdown(self):
        read=self.bus.read
        self.bus.read=lambda a,r,n=1: b'\0' if (a,r)==(0x61,0x14) else read(a,r,n)
        with self.assertRaisesRegex(RuntimeError,'LEDOUT'):
            self.d.led(0)
        self.assertTrue(all(self.bus.reg[0x61,r]==b'\0' for r in range(0x14,0x18)))
    def test_triad_stuck_busy_is_bounded(self):
        self.bus.read=lambda a,r,n=1: b'\x02'
        with self.assertRaisesRegex(TimeoutError,'TX busy'):
            self.d.vread(0)
        self.assertLess(self.bus.time,2.01)
    def test_tia_clipping_is_detected_before_adc_full_scale(self):
        self.d.adc=lambda mux=0: {"volts":1.65 if mux==6 else 1.60,"raw":25600,"near_full_scale":False}
        v=self.d.inga_as()
        self.assertTrue(v['tia_near_rail'])
        self.assertFalse(v['near_full_scale'])
        self.assertAlmostEqual(v['analog_supply_V'],3.3)
    def test_low_analog_supply_rejects_photodiode_reading(self):
        self.d.adc=lambda mux=0: {"volts":1.4 if mux==6 else .1}
        with self.assertRaisesRegex(RuntimeError,'VA3V3 supply'):
            self.d.inga_as()

if __name__=='__main__':unittest.main(verbosity=2)
