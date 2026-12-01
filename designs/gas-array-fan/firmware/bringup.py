"""MicroPython diagnostic for Gas Array B. Call run(your_initialized_100kHz_I2C).

Checks device identities and SGP41 self-test; it does not measure/classify gases.
No ESP32 pin numbers are assumed. Run only after checking both supply rails.
The SGP41 self-test briefly operates its heaters. Bosch/ENS heaters remain idle.
"""
try:
    from utime import sleep_ms
except ImportError:
    from time import sleep
    def sleep_ms(ms):
        sleep(ms / 1000)

EXPECTED = (0x36, 0x37, 0x41, 0x52, 0x59, 0x76, 0x77)

def crc8(data):
    crc = 0xff
    for byte in data:
        crc ^= byte
        for _ in range(8):
            crc = ((crc << 1) ^ (0x31 if crc & 0x80 else 0)) & 0xff
    return crc

def words_with_crc(data, count):
    if len(data) != count * 3:
        raise ValueError('Short SGP41 response')
    words = []
    for i in range(count):
        packet = data[i*3:i*3+3]
        if crc8(packet[:2]) != packet[2]:
            raise ValueError('SGP41 CRC mismatch')
        words.append((packet[0] << 8) | packet[1])
    return words

def read_register(i2c, addr, reg, length):
    data = i2c.readfrom_mem(addr, reg, length)
    if len(data) != length:
        raise ValueError('Short register response')
    return data

def sgp_command(i2c, command, wait_ms, count):
    payload = bytes((command >> 8, command & 0xff))
    if i2c.writeto(0x59, payload) != len(payload):
        raise OSError('Incomplete SGP41 command')
    sleep_ms(wait_ms)
    return words_with_crc(i2c.readfrom(0x59, count*3), count) if count else []

def run(i2c):
    """Return structured results and print explicit PASS/FAIL for each check."""
    sleep_ms(100)
    found = sorted(i2c.scan())
    results = []
    def record(name, ok, detail):
        results.append({'check':name, 'passed':bool(ok), 'detail':detail})
        print(('PASS ' if ok else 'FAIL ') + name + ': ' + str(detail))
    record('Required addresses', all(a in found for a in EXPECTED), [hex(a) for a in found])
    for ref, addr, variant in [('U1',0x76,1),('U2',0x77,1),('U3',0x36,1),('U6',0x37,2)]:
        try:
            chip = read_register(i2c, addr, 0xd0, 1)[0]
            part = read_register(i2c, addr, 0xf0, 1)[0]
            record(ref+' Bosch identity', chip==0x61 and part==variant, [hex(chip),hex(part)])
        except (OSError, ValueError) as e:
            record(ref+' Bosch identity', False, str(e))
    try:
        ident = read_register(i2c, 0x52, 0x00, 2)
        record('U5 ENS160 identity', ident==b'\x60\x01', list(ident))
    except (OSError, ValueError) as e:
        record('U5 ENS160 identity', False, str(e))
    try:
        sgp_command(i2c, 0x3615, 2, 0)  # Force idle before reading serial number.
        serial = sgp_command(i2c, 0x3682, 2, 3)
        record('U4 SGP41 serial CRC', True, serial)
        test = sgp_command(i2c, 0x280e, 330, 1)[0]
        # Datasheet table 15: bits 0 and 1 indicate VOC/NOx failures.
        record('U4 SGP41 pixel self-test', test & 0x03 == 0, hex(test))
    except (OSError, ValueError) as e:
        record('U4 SGP41 communication/self-test', False, str(e))
    finally:
        try:
            sgp_command(i2c, 0x3615, 2, 0)
        except (OSError, ValueError) as e:
            record('U4 heater-off command', False, str(e))
    passed = all(r['passed'] for r in results)
    print('IDENTITY CHECKS PASSED' if passed else 'BRING-UP FAILED: inspect failed checks')
    print('Gas measurements, heater profiles, rail droop and thermal coupling still need bench validation.')
    return {'passed':passed, 'found':found, 'results':results}
