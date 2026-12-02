package mythicc2

import (
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"strconv"
	"strings"
)

// CRC-16/MODBUS nibble table (Mythic 18 Service Manual §5.2.3), init 0xFFFF.
var nibbleTable = [16]uint16{
	0x0000, 0xCC01, 0xD801, 0x1400, 0xF001, 0x3C00, 0x2800, 0xE401,
	0xA001, 0x6C00, 0x7800, 0xB401, 0x5000, 0x9C01, 0x8801, 0x4400,
}

func CRC16(data []byte) uint16 {
	crc := uint16(0xFFFF)
	for _, b := range data {
		crc = (crc >> 4) ^ nibbleTable[(crc^uint16(b))&0x0F]
		crc = (crc >> 4) ^ nibbleTable[(crc^uint16(b>>4))&0x0F]
	}
	return crc
}

type CRCResult struct {
	Status string // crc_ok | crc_unverified | ""
	Detail string
}

// VerifyENDRESULTCRC tries candidates A/B vs field after END_RESULT;.
// TODO(verify): which candidate matches full lab frames.
func VerifyENDRESULTCRC(frame []byte) CRCResult {
	idx := indexOf(frame, []byte("END_RESULT"))
	if idx < 0 {
		return CRCResult{Status: "crc_unverified", Detail: "no END_RESULT"}
	}
	lineEnd := idx
	for lineEnd < len(frame) && frame[lineEnd] != 0x0D {
		lineEnd++
	}
	line := string(frame[idx:lineEnd])
	parts := strings.Split(line, ";")
	field := ""
	if len(parts) > 1 {
		field = strings.TrimSpace(parts[1])
	}
	// A: bytes before END_RESULT line (up to CR of previous line)
	aEnd := idx
	if aEnd > 0 && frame[aEnd-1] == 0x0D {
		// keep through previous CR
	} else if aEnd > 0 {
		// trim to previous CR
		p := aEnd - 1
		for p >= 0 && frame[p] != 0x0D {
			p--
		}
		if p >= 0 {
			aEnd = p + 1
		}
	}
	candA := frame[:aEnd]
	// B: through END_RESULT;
	bEnd := idx + len("END_RESULT")
	if bEnd < len(frame) && frame[bEnd] == ';' {
		bEnd++
	}
	candB := frame[:bEnd]
	var details []string
	for _, c := range []struct {
		name string
		data []byte
	}{{"A", candA}, {"B", candB}} {
		v := CRC16(c.data)
		details = append(details, fmt.Sprintf("%s=0x%04X", c.name, v))
		if matchCRCField(field, v) {
			return CRCResult{Status: "crc_ok", Detail: c.name + "/hex"}
		}
	}
	return CRCResult{Status: "crc_unverified", Detail: fmt.Sprintf("field=%q computed=%s", field, strings.Join(details, ","))}
}

func matchCRCField(field string, v uint16) bool {
	if field == "" {
		return false
	}
	f := strings.TrimPrefix(strings.ToUpper(strings.TrimSpace(field)), "0X")
	hex4 := fmt.Sprintf("%04X", v)
	if strings.EqualFold(f, hex4) {
		return true
	}
	// swapped bytes
	swapped := binary.BigEndian.Uint16([]byte{byte(v), byte(v >> 8)})
	if strings.EqualFold(f, fmt.Sprintf("%04X", swapped)) {
		return true
	}
	if n, err := strconv.ParseUint(f, 10, 16); err == nil && uint16(n) == v {
		return true
	}
	if _, err := hex.DecodeString(f); err == nil && len(f) == 4 && strings.EqualFold(f, hex4) {
		return true
	}
	return false
}

func indexOf(b, sub []byte) int {
	return strings.Index(string(b), string(sub))
}
