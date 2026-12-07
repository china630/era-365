package ack

import (
	"fmt"
	"strings"
	"time"
	"unicode"

	"era/lab-connector/internal/core/framer"
	"era/lab-connector/internal/core/parser"
)

type Builder struct{}

func NewHL7ACK() *Builder { return &Builder{} }

func isASCII(s string) bool {
	for _, r := range s {
		if r > unicode.MaxASCII {
			return false
		}
	}
	return true
}

// ACKR01 builds ACK^R01 with a trailing CR. Time is the local PC clock.
// Finecare FS-114 (HL7 2.4): MSH-9 is ACK^R01, MSH-12 echoes the inbound
// version, MSH-16/17/18 echo processing id, country, and charset
// (0|CHN|Unicode on FS-114), MSA is AA plus the inbound MSH-10.
func (b *Builder) ACKR01(in *parser.Message, code string) (string, error) {
	if in == nil {
		return "", fmt.Errorf("nil message")
	}
	if code == "" {
		code = "AA"
	}
	ctrl := in.ControlID()
	if ctrl == "" {
		return "", fmt.Errorf("empty MSH-10")
	}
	ver := in.Version()
	if ver == "" {
		ver = "2.3.1"
	}
	ts := time.Now().Format("20060102150405")
	msh3, msh4 := in.Get("MSH-3"), in.Get("MSH-4")
	if !isASCII(msh3) {
		msh3 = ""
	}
	if !isASCII(msh4) {
		msh4 = ""
	}
	msh16 := in.Get("MSH-16")
	country := in.Get("MSH-17")
	chard := in.Get("MSH-18")
	if !isASCII(msh16) {
		msh16 = ""
	}
	if !isASCII(chard) {
		chard = ""
	}
	if !isASCII(country) {
		country = ""
	}
	// MSH-9 stays ACK^R01 (repo LIS spec), even when the analyzer sends
	// ORU^R01^ORU_R01. Fields after MSH-12: 13-15 empty, 16 processing id,
	// 17 country, 18 charset.
	msh := fmt.Sprintf("MSH|^~\\&|ERA|CONN|%s|%s|%s||ACK^R01|%s|P|%s||||%s|%s|%s",
		msh3, msh4, ts, ctrl, ver, msh16, country, chard)
	msa := fmt.Sprintf("MSA|%s|%s", code, ctrl)
	return msh + "\r" + msa + "\r", nil
}

func (b *Builder) FrameACK(body string, framing string) []byte {
	raw := []byte(body)
	if strings.EqualFold(framing, "mllp") {
		return framer.Wrap(raw)
	}
	return raw
}

func MythicACKResultOK() []byte {
	return []byte("ACK_RESULT;OK;\r")
}

func MythicACKReady() []byte {
	return []byte("ACK_RESULT_READY\r")
}

func (b *Builder) QCKQ02(in *parser.Message, qak string) string {
	ctrl := in.ControlID()
	ver := in.Version()
	if ver == "" {
		ver = "2.3.1"
	}
	ts := time.Now().Format("20060102150405")
	msh := fmt.Sprintf("MSH|^~\\&|ERA|CONN|DEV|LAB|%s||QCK^Q02|%s|P|%s\r", ts, ctrl, ver)
	msa := fmt.Sprintf("MSA|AA|%s\r", ctrl)
	if qak == "" {
		qak = "OK"
	}
	qakSeg := fmt.Sprintf("QAK|SR|OK|%s\r", qak)
	return msh + msa + qakSeg
}
