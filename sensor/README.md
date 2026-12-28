# Aetheris sensor

A decoy server in one container.
It offers SSH (through [Cowrie](https://github.com/cowrie/cowrie)) and a web login page, and sends what visitors do to your Aetheris dashboard.

## Run it

Add a sensor in the dashboard under **Sensors** and run the command it shows on a spare host with Docker.
The decoy takes ports 22 and 80, so move the host's own SSH server to another port first and check that you can still log in.

Use a host that holds nothing you care about, on a network you own or may test.

| Variable | Meaning |
| --- | --- |
| `AETHERIS_URL` | Address of your Aetheris app. |
| `AETHERIS_KEY` | The key shown once when you add the sensor. |
| `AETHERIS_HTTP_PORT` | Port of the web decoy inside the container, 8080 by default. |

## What it does not do

- It does not detect attacks on your real servers, only visits to the decoy.
- Events wait in memory while Aetheris is unreachable. A restart loses them.
- Visitors can make the decoy download files, as they would on a real server. Those files stay in the container's 64 MB temporary folder and are never run.
- Behind a load balancer or Docker's userland proxy, the source address may be the proxy's.

## Test a change

`e2e.py` plays the Aetheris server, connects to the sensor over SSH and HTTP, and checks what arrives.
See `.github/workflows/sensor.yml` for the exact commands.
